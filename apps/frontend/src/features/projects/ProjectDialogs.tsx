'use client';

import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { Controller, FormProvider, useFormContext, useWatch } from 'react-hook-form';
import {
  ACCENT_COLORS,
  PROJECT_LIMITS,
  projectCreateSchema,
  projectMembersReplaceSchema,
  projectUpdateSchema,
  suggestProjectKey,
  type ProjectCreateValues,
  type ProjectDetail,
  type ProjectMembersReplaceInput,
  type ProjectUpdateInput,
} from '@vellum/shared';
import { Modal } from '@/components/feedback/Modal';
import { useToast } from '@/components/feedback/Toast';
import { FormError, FormField, FormInput, FormTextarea } from '@/components/forms';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { invalidateQueries, setQueryData } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { cn } from '@/lib/cn';
import { createProject, PROJECTS_KEY, projectKeys, RELATED_KEYS, replaceMembers, updateProject } from './api';
import { MemberPicker } from './MemberPicker';
import { TONE } from './tones';

/** Accent swatches as a native radio group: arrow keys move between colours. */
function ColorSwatches() {
  const { register } = useFormContext<{ color: string }>();
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-medium text-ink">Colour</legend>
      <div className="flex flex-wrap gap-2.5">
        {ACCENT_COLORS.map((c) => (
          <label key={c} className="group relative cursor-pointer" title={TONE[c].label}>
            <input type="radio" value={c} {...register('color')} className="peer sr-only" />
            <span className="sr-only">{TONE[c].label}</span>
            <span
              aria-hidden
              className={cn(
                'blade-sm flex size-9 items-center justify-center shadow-card ring-offset-2 ring-offset-surface transition-transform duration-200 group-hover:scale-110 peer-checked:scale-110 peer-checked:ring-2 peer-checked:[&>svg]:opacity-100 peer-focus-visible:ring-2 peer-focus-visible:ring-focus',
                TONE[c].bg,
                TONE[c].ring,
              )}
            >
              <Check className="size-4 text-white opacity-0 drop-shadow transition-opacity" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function KeyPreview() {
  const key = useWatch<{ key: string }, 'key'>({ name: 'key' });
  const color = useWatch<{ color: keyof typeof TONE }, 'color'>({ name: 'color' });
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-3">
      Tasks will be numbered
      <span className={cn('blade-sm px-1.5 py-0.5 font-mono font-semibold text-white', TONE[color]?.bg ?? 'bg-accent')}>{(key || 'KEY').toUpperCase()}-1</span>
    </span>
  );
}

const CREATE_DEFAULTS = { name: '', key: '', description: '', color: 'sakura' as const, members: [] };

/** Create a project. Mount it only while open so that each opening starts fresh. */
export function NewProjectDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const submit = useCallback(
    async (values: ProjectCreateValues) => {
      const project = await createProject({ ...values, description: values.description || undefined });
      invalidateQueries(PROJECTS_KEY, ...RELATED_KEYS);
      toast.success(`“${project.name}” is ready`);
      onClose();
      router.push(`/projects/${project.id}`);
    },
    [onClose, router, toast],
  );
  const { form, onSubmit } = useZodForm(projectCreateSchema, { defaultValues: CREATE_DEFAULTS }, submit);
  const { control, setValue, getFieldState } = form;
  const name = useWatch({ control, name: 'name' });

  // Suggest a key from the name until the person types one themselves.
  useEffect(() => {
    if (!getFieldState('key').isDirty) setValue('key', suggestProjectKey(name ?? ''), { shouldValidate: Boolean(name) });
  }, [name, getFieldState, setValue]);

  const me = { id: user.id, fullName: user.fullName, email: user.email, avatarUrl: user.avatarUrl };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="New project"
      description="Give it a name, a short key for task numbers, and invite your crew."
      dismissible={!form.formState.isSubmitting}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="project-create-form" loading={form.formState.isSubmitting}>Create project</Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="project-create-form" onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
            <FormInput name="name" label="Name" required maxLength={PROJECT_LIMITS.nameMax} placeholder="Moonlit garden" autoFocus />
            <FormInput name="key" label="Key" required maxLength={PROJECT_LIMITS.keyMax} className="[&_input]:font-mono [&_input]:tracking-[0.2em] [&_input]:uppercase" autoComplete="off" />
          </div>
          <KeyPreview />
          <ColorSwatches />
          <FormTextarea name="description" label="Description" rows={3} maxLength={PROJECT_LIMITS.descriptionMax} />
          <FormField name="members" label="Members" hint="Editors can create and move tasks; viewers can only look.">
            <Controller
              control={control}
              name="members"
              render={({ field }) => <MemberPicker value={field.value ?? []} onChange={field.onChange} onBlur={field.onBlur} known={[]} locked={{ user: me, role: 'OWNER' }} />}
            />
          </FormField>
        </form>
      </FormProvider>
    </Modal>
  );
}

/** Edit name, description and colour. Mount only while open. */
export function EditProjectDialog({ project, onClose }: { project: ProjectDetail; onClose: () => void }) {
  const toast = useToast();
  const submit = useCallback(
    async (values: ProjectUpdateInput) => {
      const updated = await updateProject(project.id, values);
      setQueryData(projectKeys.detail(project.id), updated);
      invalidateQueries(`${PROJECTS_KEY}:list`, ...RELATED_KEYS);
      toast.success('Project updated');
      onClose();
    },
    [project.id, onClose, toast],
  );
  const { form, onSubmit } = useZodForm(
    projectUpdateSchema,
    { defaultValues: { name: project.name, description: project.description ?? '', color: project.color } },
    submit,
  );
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit project"
      description={`Key ${project.key} stays the same so task numbers never change.`}
      dismissible={!form.formState.isSubmitting}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="project-edit-form" loading={form.formState.isSubmitting} disabled={!form.formState.isDirty}>Save</Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="project-edit-form" onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          <FormInput name="name" label="Name" required maxLength={PROJECT_LIMITS.nameMax} />
          <ColorSwatches />
          <FormTextarea name="description" label="Description" rows={3} maxLength={PROJECT_LIMITS.descriptionMax} />
        </form>
      </FormProvider>
    </Modal>
  );
}

/** Replace the member list. At least one owner must remain. Mount only while open. */
export function MembersDialog({ project, onClose }: { project: ProjectDetail; onClose: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const { can } = useAuth();
  const submit = useCallback(
    async (values: ProjectMembersReplaceInput) => {
      const updated = await replaceMembers(project.id, values.members);
      invalidateQueries(PROJECTS_KEY, ...RELATED_KEYS);
      toast.success('Members updated');
      onClose();
      if (!updated.myRole && !can('projects.manage')) router.push('/projects');
      else setQueryData(projectKeys.detail(project.id), updated);
    },
    [project.id, onClose, toast, can, router],
  );
  const { form, onSubmit } = useZodForm(
    projectMembersReplaceSchema,
    { defaultValues: { members: project.members.map((m) => ({ userId: m.user.id, role: m.role })) } },
    submit,
  );
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Project members"
      description="Owners manage the project, editors work on tasks, viewers follow along."
      dismissible={!form.formState.isSubmitting}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="project-members-form" loading={form.formState.isSubmitting} disabled={!form.formState.isDirty}>Save members</Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="project-members-form" onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          <FormField name="members" label="Members" hideLabel>
            <Controller
              control={form.control}
              name="members"
              render={({ field }) => <MemberPicker value={field.value} onChange={field.onChange} onBlur={field.onBlur} known={project.members.map((m) => m.user)} />}
            />
          </FormField>
        </form>
      </FormProvider>
    </Modal>
  );
}
