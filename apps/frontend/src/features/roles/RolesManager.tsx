'use client';

import { Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { FIELD_LIMITS, PERMISSION_DEFINITIONS, SYSTEM_ROLES, type RoleDetail } from '@vellum/shared';
import { roleSchema, type RoleInput } from '@vellum/shared/schemas';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { Alert } from '@/components/feedback/Alert';
import { DeleteConfirmation } from '@/components/feedback/DeleteConfirmation';
import { Drawer } from '@/components/feedback/Drawer';
import { useToast } from '@/components/feedback/Toast';
import { FormError, FormInput, FormTextarea } from '@/components/forms';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { useAuth } from '@/features/auth/AuthProvider';
import { ROLES_KEY, fetchRoles } from '@/features/users/api';
import { useApiMutation } from '@/hooks/useApiMutation';
import { invalidateQueries, useApiQuery } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { api } from '@/lib/api/client';
import { PermissionPicker } from './PermissionPicker';

const EMPTY: RoleInput = { name: '', description: '', permissions: [] };
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

function RoleEditor({ target, onClose }: { target: RoleDetail | 'new' | null; onClose: () => void }) {
  const { user, can } = useAuth();
  const toast = useToast();
  const role = target && target !== 'new' ? target : null;
  const isAdmin = role?.key === SYSTEM_ROLES.ADMIN;
  const isOwn = role?.id === user.role.id;
  const readOnly = !can('roles.manage') || isOwn;

  const submit = useCallback(
    async (values: RoleInput) => {
      if (!role) {
        await api.post('/roles', values);
      } else {
        await api.patch(`/roles/${role.id}`, { name: values.name, description: values.description });
        if (!isAdmin && !sameSet(values.permissions, role.permissions)) await api.put(`/roles/${role.id}/permissions`, { permissions: values.permissions });
      }
      invalidateQueries(ROLES_KEY, 'users');
      toast.success(role ? 'Role updated' : 'Role created');
      onClose();
    },
    [role, isAdmin, onClose, toast],
  );
  const { form, onSubmit } = useZodForm(roleSchema, { defaultValues: EMPTY }, submit);
  const { reset } = form;
  useEffect(() => {
    if (target) reset(role ? { name: role.name, description: role.description ?? '', permissions: role.permissions } : EMPTY);
  }, [target, role, reset]);

  return (
    <Drawer
      open={target !== null}
      onClose={onClose}
      title={role ? role.name : 'New role'}
      description={role ? `${role.userCount} member${role.userCount === 1 ? '' : 's'}` : 'Pick exactly what this role can do.'}
      footer={
        !readOnly && (
          <>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" form="role-form" loading={form.formState.isSubmitting} disabled={Boolean(role) && !form.formState.isDirty}>
              {role ? 'Save role' : 'Create role'}
            </Button>
          </>
        )
      }
    >
      <FormProvider {...form}>
        <form id="role-form" onSubmit={onSubmit} noValidate className="space-y-5">
          {isOwn && <Alert tone="info">This is your own role, so it can&apos;t be changed by you.</Alert>}
          {isAdmin && !isOwn && <Alert tone="info">The Administrator role always has every permission.</Alert>}
          <FormError />
          <fieldset disabled={readOnly} className="space-y-5">
            <FormInput name="name" label="Name" required maxLength={FIELD_LIMITS.roleNameMax} readOnly={role?.isSystem} hint={role?.isSystem ? 'Built-in roles keep their name.' : undefined} />
            <FormTextarea name="description" label="Description" rows={2} maxLength={FIELD_LIMITS.roleDescriptionMax} />
          </fieldset>
          <PermissionPicker name="permissions" grantable={new Set(user.permissions)} disabled={readOnly || isAdmin} />
        </form>
      </FormProvider>
    </Drawer>
  );
}

function RolesContent() {
  const { can } = useAuth();
  const roles = useApiQuery(ROLES_KEY, fetchRoles);
  const [editing, setEditing] = useState<RoleDetail | 'new' | null>(null);
  const [deleting, setDeleting] = useState<RoleDetail | null>(null);
  const closeEditor = useCallback(() => setEditing(null), []);
  const remove = useApiMutation(useCallback((r: RoleDetail) => api.delete(`/roles/${r.id}`), []), {
    successMessage: 'Role deleted',
    invalidate: [ROLES_KEY],
    onSuccess: () => setDeleting(null),
  });

  return (
    <PageContainer>
      <PageHeader kanji="役割" kanjiMeaning="Roles"
        eyebrow="Administration"
        title="Roles & permissions"
        description="Roles bundle permissions. Everyone has exactly one role."
        actions={can('roles.manage') && <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>New role</Button>}
      />
      {roles.error ? (
        <ErrorState error={roles.error} onRetry={roles.refetch} />
      ) : !roles.data ? (
        <LoadingState rows={4} />
      ) : roles.data.length === 0 ? (
        <EmptyState icon={<ShieldCheck />} title="No roles" />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.data.map((r) => (
            <li key={r.id} className="flex flex-col rounded-xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-medium">
                    {r.name} {r.isSystem && <Badge icon={<Lock className="size-3" />}>Built-in</Badge>}
                  </h2>
                  <p className="mt-1 text-[13px] text-ink-3">{r.description ?? 'No description'}</p>
                </div>
                <span className="tabular shrink-0 text-[13px] text-ink-3">{r.userCount} {r.userCount === 1 ? 'member' : 'members'}</span>
              </div>
              <p className="mt-4 text-[13px] text-ink-2">
                <span className="tabular font-medium text-ink">{r.permissions.length}</span> of {PERMISSION_DEFINITIONS.length} permissions
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-sunken" aria-hidden>
                <div className="h-full rounded-full bg-accent" style={{ width: `${(r.permissions.length / PERMISSION_DEFINITIONS.length) * 100}%` }} />
              </div>
              <div className="mt-5 flex gap-2 pt-1">
                <Button variant="secondary" size="sm" onClick={() => setEditing(r)}>
                  {can('roles.manage') ? 'Edit' : 'View'}
                </Button>
                {can('roles.manage') && !r.isSystem && (
                  <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} onClick={() => setDeleting(r)} disabled={r.userCount > 0} title={r.userCount > 0 ? 'Reassign members before deleting' : undefined}>
                    Delete
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <RoleEditor target={editing} onClose={closeEditor} />
      <DeleteConfirmation
        open={deleting !== null}
        resource="role"
        name={deleting?.name ?? ''}
        pending={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && void remove.run(deleting).catch(() => undefined)}
      />
    </PageContainer>
  );
}

export function RolesManager() {
  return (
    <RequirePermission permission="roles.read">
      <RolesContent />
    </RequirePermission>
  );
}
