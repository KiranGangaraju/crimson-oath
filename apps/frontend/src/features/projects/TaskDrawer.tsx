'use client';

import { MessageSquare, Pencil, Send, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Controller, FormProvider } from 'react-hook-form';
import {
  PROJECT_LIMITS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  taskCommentSchema,
  taskFormSchema,
  type ProjectDetail,
  type TaskComment,
  type TaskDetail,
  type TaskFormValues,
  type UpdateTaskRequest,
} from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { Drawer } from '@/components/feedback/Drawer';
import { useToast } from '@/components/feedback/Toast';
import { FormDatePicker, FormError, FormField, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Textarea } from '@/components/ui/Textarea';
import { TagInput } from '@/features/documents/TagInput';
import { useApiMutation } from '@/hooks/useApiMutation';
import { invalidateQueries, setQueryData, useApiQuery } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative } from '@/lib/format';
import { addComment, deleteComment, deleteTask, editComment, fetchComments, fetchTask, PROJECTS_KEY, projectKeys, RELATED_KEYS, updateTask } from './api';
import { TONE } from './tones';
import { DueBadge, PriorityIcon, StatusPill } from './visuals';

const STATUS_OPTIONS = TASK_STATUSES.map((s) => ({ value: s, label: TASK_STATUS_LABELS[s] }));
const PRIORITY_OPTIONS = TASK_PRIORITIES.map((p) => ({ value: p, label: TASK_PRIORITY_LABELS[p] }));

function refreshProject(projectId: string) {
  invalidateQueries(`${PROJECTS_KEY}:board:${projectId}`, `${PROJECTS_KEY}:tasks:${projectId}`, projectKeys.detail(projectId), `${PROJECTS_KEY}:list`, ...RELATED_KEYS);
}

const toFormValues = (task: TaskDetail): TaskFormValues => ({
  title: task.title,
  description: task.description ?? '',
  status: task.status,
  priority: task.priority,
  assigneeId: task.assignee?.id ?? '',
  dueDate: task.dueDate ?? '',
  labels: task.labels,
});

// ─── Editor ──────────────────────────────────────────────────────────────────

function TaskEditor({ task, project, onDelete }: { task: TaskDetail; project: ProjectDetail; onDelete: () => void }) {
  const toast = useToast();
  const submit = useCallback(
    async (values: TaskFormValues, form: { formState: { dirtyFields: Partial<Record<keyof TaskFormValues, unknown>> } }) => {
      const dirty = form.formState.dirtyFields;
      const body: UpdateTaskRequest = {};
      if (dirty.title) body.title = values.title;
      if (dirty.description) body.description = values.description;
      if (dirty.status) body.status = values.status;
      if (dirty.priority) body.priority = values.priority;
      if (dirty.assigneeId) body.assigneeId = values.assigneeId || null;
      if (dirty.dueDate) body.dueDate = values.dueDate || null;
      if (dirty.labels) body.labels = values.labels;
      const updated = await updateTask(task.id, body);
      setQueryData(projectKeys.task(task.id), updated);
      refreshProject(project.id);
      toast.success(`${updated.key} saved`);
    },
    [task.id, project.id, toast],
  );
  const { form, onSubmit } = useZodForm(taskFormSchema, { defaultValues: toFormValues(task) }, submit);
  const assigneeOptions = project.members.map((m) => ({ value: m.user.id, label: m.user.fullName }));
  if (task.assignee && !assigneeOptions.some((o) => o.value === task.assignee!.id)) assigneeOptions.push({ value: task.assignee.id, label: task.assignee.fullName });
  const readOnly = !task.canEdit;

  return (
    <FormProvider {...form}>
      <form id="task-form" onSubmit={onSubmit} noValidate>
        <fieldset disabled={readOnly || form.formState.isSubmitting} className="space-y-5">
          <FormError />
          <FormInput
            name="title"
            label="Title"
            hideLabel
            required
            maxLength={PROJECT_LIMITS.taskTitleMax}
            className="[&_input]:h-12 [&_input]:font-display [&_input]:text-xl [&_input]:font-bold [&_input]:tracking-tight"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormSelect name="status" label="Status" options={STATUS_OPTIONS} />
            <FormSelect name="priority" label="Priority" options={PRIORITY_OPTIONS} />
            <FormSelect name="assigneeId" label="Assignee" options={assigneeOptions} placeholder="Unassigned" />
            <FormDatePicker name="dueDate" label="Due date" />
          </div>
          <FormField name="labels" label="Labels" hint="Press Enter to add a label.">
            <Controller control={form.control} name="labels" render={({ field }) => <TagInput value={field.value ?? []} onChange={field.onChange} onBlur={field.onBlur} />} />
          </FormField>
          <FormTextarea name="description" label="Description" rows={5} maxLength={PROJECT_LIMITS.taskDescriptionMax} />
        </fieldset>
        {!readOnly && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={onDelete} className="text-danger hover:bg-danger-soft hover:text-danger">
              Delete
            </Button>
            <span className="flex-1" />
            <Button variant="ghost" onClick={() => form.reset()} disabled={!form.formState.isDirty || form.formState.isSubmitting}>
              Discard
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting} disabled={!form.formState.isDirty}>
              Save changes
            </Button>
          </div>
        )}
      </form>
    </FormProvider>
  );
}

// ─── Comments ────────────────────────────────────────────────────────────────

function CommentComposer({ onSubmit, initial = '', submitLabel, onCancel, autoFocus }: { onSubmit: (body: string) => Promise<unknown>; initial?: string; submitLabel: string; onCancel?: () => void; autoFocus?: boolean }) {
  const [body, setBody] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const send = async () => {
    const parsed = taskCommentSchema.safeParse({ body });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Write a comment first');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSubmit(parsed.data.body);
      setBody('');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="space-y-2">
      <Textarea
        aria-label={submitLabel}
        value={body}
        rows={3}
        maxLength={PROJECT_LIMITS.commentMax}
        autoFocus={autoFocus}
        invalid={Boolean(error)}
        placeholder="Share an update… (Ctrl+Enter to send)"
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void send();
          }
          if (e.key === 'Escape' && onCancel) {
            e.preventDefault();
            e.stopPropagation();
            onCancel();
          }
        }}
      />
      {error && <p className="text-xs font-medium text-danger" role="alert">{error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>}
        <Button size="sm" icon={<Send className="size-3.5" />} loading={pending} disabled={!body.trim()} onClick={() => void send()}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

function CommentItem({ comment, taskId, onDelete }: { comment: TaskComment; taskId: string; onDelete: () => void }) {
  const [editing, setEditing] = useState(false);
  const save = async (body: string) => {
    const updated = await editComment(taskId, comment.id, body);
    invalidateQueries(projectKeys.comments(taskId));
    setEditing(false);
    return updated;
  };
  return (
    <li className="group/comment flex animate-rise gap-3">
      <Avatar name={comment.author.fullName} src={comment.author.avatarUrl} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-sm font-semibold">{comment.author.fullName}</span>
          <time dateTime={comment.createdAt} title={formatDateTime(comment.createdAt)} className="text-xs text-ink-3">
            {formatRelative(comment.createdAt)}
          </time>
          {comment.edited && <span className="text-xs text-ink-3">(edited)</span>}
          <span className="ml-auto flex opacity-100 transition-opacity sm:opacity-0 sm:group-hover/comment:opacity-100 sm:group-focus-within/comment:opacity-100">
            {comment.canEdit && !editing && <IconButton size="sm" label="Edit comment" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(true)} />}
            {comment.canDelete && <IconButton size="sm" tone="danger" label="Delete comment" icon={<Trash2 className="size-3.5" />} onClick={onDelete} />}
          </span>
        </div>
        {editing ? (
          <div className="mt-1.5">
            <CommentComposer initial={comment.body} submitLabel="Save comment" onSubmit={save} onCancel={() => setEditing(false)} autoFocus />
          </div>
        ) : (
          <p className="mt-1 rounded-lg rounded-tl-none border border-line bg-surface-2 px-3 py-2 text-[14px] leading-6 break-words whitespace-pre-wrap text-ink-2">{comment.body}</p>
        )}
      </div>
    </li>
  );
}

function TaskComments({ task, projectId }: { task: TaskDetail; projectId: string }) {
  const key = projectKeys.comments(task.id);
  const comments = useApiQuery(key, (signal) => fetchComments(task.id, signal));
  const [deleting, setDeleting] = useState<TaskComment | null>(null);
  const remove = useApiMutation(useCallback((c: TaskComment) => deleteComment(task.id, c.id), [task.id]), {
    successMessage: 'Comment deleted',
    invalidate: [key, `${PROJECTS_KEY}:board:${projectId}`],
    onSuccess: () => setDeleting(null),
  });
  const add = async (body: string) => {
    await addComment(task.id, body);
    invalidateQueries(key, `${PROJECTS_KEY}:board:${projectId}`, `${PROJECTS_KEY}:tasks:${projectId}`);
  };

  return (
    <section aria-labelledby="task-comments-heading" className="mt-8 border-t border-line pt-6">
      <h3 id="task-comments-heading" className="slash-underline mb-4 flex items-center gap-2 pb-1.5 font-display text-base font-bold tracking-wide uppercase">
        <MessageSquare className="size-4 text-accent-text" aria-hidden />
        Comments
        {comments.data && <span className="tabular rounded-sm bg-accent-soft px-2 text-xs text-accent-text">{comments.data.length}</span>}
      </h3>
      {comments.error ? (
        <ErrorState error={comments.error} onRetry={comments.refetch} />
      ) : !comments.data ? (
        <LoadingState rows={2} />
      ) : comments.data.length === 0 ? (
        <p className="mb-4 rounded-lg border border-dashed border-line px-4 py-5 text-center text-sm text-ink-3">No comments yet. Start the conversation.</p>
      ) : (
        <ul className="mb-5 space-y-4">
          {comments.data.map((c) => (
            <CommentItem key={`${c.id}:${c.updatedAt}`} comment={c} taskId={task.id} onDelete={() => setDeleting(c)} />
          ))}
        </ul>
      )}
      {task.canEdit ? (
        <CommentComposer submitLabel="Comment" onSubmit={add} />
      ) : (
        <p className="text-xs text-ink-3">Only owners and editors can comment on this project.</p>
      )}
      <ConfirmationDialog
        open={deleting !== null}
        tone="danger"
        title="Delete comment?"
        description="This comment will be removed for everyone."
        confirmLabel="Delete comment"
        pending={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && void remove.run(deleting).catch(() => undefined)}
      />
    </section>
  );
}

// ─── Drawer ──────────────────────────────────────────────────────────────────

export function TaskDrawer({ taskId, project, onClose }: { taskId: string | null; project: ProjectDetail; onClose: () => void }) {
  const query = useApiQuery(taskId ? projectKeys.task(taskId) : null, (signal) => fetchTask(taskId!, signal));
  const task = query.data && query.data.id === taskId ? query.data : undefined;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useApiMutation(useCallback((id: string) => deleteTask(id), []), {
    successMessage: 'Task deleted',
    onSuccess: () => {
      setConfirmDelete(false);
      refreshProject(project.id);
      onClose();
    },
  });

  return (
    <Drawer open={taskId !== null} onClose={onClose} title={task ? task.key : 'Task'} description={task ? `${project.name} · ${TASK_STATUS_LABELS[task.status]}` : undefined}>
      {query.error ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : !task ? (
        <LoadingState rows={5} />
      ) : (
        <div className="animate-fade-in">
          <div className={cn('-mx-6 -mt-5 mb-5 flex flex-wrap items-center gap-2 border-b border-line px-6 py-3', TONE[project.color].soft)}>
            <StatusPill status={task.status} />
            <PriorityIcon priority={task.priority} withLabel />
            <DueBadge dueDate={task.dueDate} status={task.status} />
            {!task.canEdit && <span className="ml-auto text-xs font-medium text-ink-3">Read-only</span>}
          </div>
          <TaskEditor key={`${task.id}:${task.updatedAt}`} task={task} project={project} onDelete={() => setConfirmDelete(true)} />

          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-line bg-surface-2 p-4 text-[13px]">
            <div>
              <dt className="text-ink-3">Reporter</dt>
              <dd className="mt-1 flex items-center gap-2 font-medium">
                <Avatar name={task.reporter.fullName} src={task.reporter.avatarUrl} size="xs" />
                <span className="truncate">{task.reporter.fullName}</span>
              </dd>
            </div>
            <div>
              <dt className="text-ink-3">Created</dt>
              <dd className="mt-1 font-medium" title={formatDateTime(task.createdAt)}>{formatDateTime(task.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Updated</dt>
              <dd className="mt-1 font-medium" title={formatDateTime(task.updatedAt)}>{formatRelative(task.updatedAt)}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Completed</dt>
              <dd className="mt-1 font-medium">{task.completedAt ? formatDateTime(task.completedAt) : '—'}</dd>
            </div>
          </dl>

          <TaskComments task={task} projectId={project.id} />
          <ConfirmationDialog
            open={confirmDelete}
            tone="danger"
            title={`Delete ${task.key}?`}
            description={<><span className="font-medium text-ink">{task.title}</span> and its comments will be permanently deleted.</>}
            confirmLabel="Delete task"
            pending={remove.isPending}
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => void remove.run(task.id).catch(() => undefined)}
          />
        </div>
      )}
    </Drawer>
  );
}
