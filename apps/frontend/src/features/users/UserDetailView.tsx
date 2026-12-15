'use client';

import { MailPlus, MoreHorizontal, Power, PowerOff, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { FIELD_LIMITS, type ActivityEntry, type UserDetail } from '@vellum/shared';
import { userUpdateSchema, type UserUpdateInput } from '@vellum/shared/schemas';
import { ActivityTimeline } from '@/components/data-display/ActivityTimeline';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { DeleteConfirmation } from '@/components/feedback/DeleteConfirmation';
import { useToast } from '@/components/feedback/Toast';
import { FormActions, FormError, FormInput, FormResetButton, FormSelect, FormSubmitButton } from '@/components/forms';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { UserProfileCard } from '@/components/shared/UserProfileCard';
import { Dropdown, type DropdownItem } from '@/components/ui/Dropdown';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiMutation } from '@/hooks/useApiMutation';
import { invalidateQueries, useApiQuery } from '@/hooks/useApiQuery';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { useZodForm } from '@/hooks/useZodForm';
import { api } from '@/lib/api/client';
import { formatDateTime, formatNumber } from '@/lib/format';
import { ROLES_KEY, USERS_KEY, fetchRoles } from './api';

const toValues = (u: UserDetail): UserUpdateInput => ({
  firstName: u.firstName,
  lastName: u.lastName,
  roleId: u.role.id,
  status: u.status,
  jobTitle: u.jobTitle ?? '',
  department: u.department ?? '',
});

function EditUserForm({ user, onSaved }: { user: UserDetail; onSaved: () => void }) {
  const toast = useToast();
  const { can } = useAuth();
  const roles = useApiQuery(can('roles.read') ? ROLES_KEY : null, fetchRoles);
  const submit = useCallback(
    // Status changes go through the explicit activate/deactivate actions.
    async ({ status: _status, ...values }: UserUpdateInput) => {
      await api.patch(`/users/${user.id}`, values);
      toast.success('Changes saved');
      onSaved();
    },
    [user.id, toast, onSaved],
  );
  const { form, onSubmit } = useZodForm(userUpdateSchema, { defaultValues: toValues(user) }, submit);
  useUnsavedChangesWarning(form.formState.isDirty);
  const roleOptions = roles.data?.map((r) => ({ value: r.id, label: r.name })) ?? [{ value: user.role.id, label: user.role.name }];

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError />
        <div className="grid gap-5 sm:grid-cols-2">
          <FormInput name="firstName" label="First name" required />
          <FormInput name="lastName" label="Last name" required />
          <FormInput name="jobTitle" label="Job title" maxLength={FIELD_LIMITS.jobTitleMax} />
          <FormInput name="department" label="Department" maxLength={FIELD_LIMITS.departmentMax} />
        </div>
        <FormSelect name="roleId" label="Role" required options={roleOptions} hint="You can only grant roles whose permissions you hold yourself." />
        <FormActions>
          <FormResetButton />
          <FormSubmitButton requireDirty>Save changes</FormSubmitButton>
        </FormActions>
      </form>
    </FormProvider>
  );
}

function UserActivity({ id }: { id: string }) {
  const activity = useApiQuery(`activity:user:${id}`, (signal) => api.list<ActivityEntry>('/activity', { query: { actorId: id, pageSize: 15 }, signal }));
  if (activity.error) return <ErrorState error={activity.error} onRetry={activity.refetch} />;
  if (!activity.data) return <LoadingState rows={3} />;
  if (!activity.data.data.length) return <p className="py-6 text-center text-sm text-ink-3">No activity yet.</p>;
  return <ActivityTimeline entries={activity.data.data} compact />;
}

type Pending = 'deactivate' | 'activate' | 'delete' | null;

function UserDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const { user: me, can } = useAuth();
  const key = `${USERS_KEY}:detail:${id}`;
  const query = useApiQuery(key, (signal) => api.get<UserDetail>(`/users/${id}`, { signal }));
  const [confirm, setConfirm] = useState<Pending>(null);
  const refresh = useCallback(() => invalidateQueries(USERS_KEY, 'dashboard', ROLES_KEY, 'activity'), []);
  const close = () => setConfirm(null);

  const setStatus = useApiMutation(useCallback((action: 'activate' | 'deactivate') => api.post(`/users/${id}/${action}`), [id]), {
    successMessage: 'Account updated',
    onSuccess: () => {
      refresh();
      close();
    },
  });
  const resend = useApiMutation(useCallback(() => api.post(`/users/${id}/resend-invitation`), [id]), { successMessage: 'Invitation re-sent' });
  const remove = useApiMutation(useCallback(() => api.delete(`/users/${id}`), [id]), {
    successMessage: 'Person deleted',
    onSuccess: () => {
      refresh();
      router.replace('/users');
    },
  });

  if (query.error) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!query.data) return <LoadingState rows={5} label="Loading person" />;
  const u = query.data;
  const self = u.id === me.id;

  const actions: DropdownItem[] = [];
  if (can('users.create') && u.status === 'PENDING') actions.push({ label: 'Resend invitation', icon: <MailPlus />, onSelect: () => void resend.run().catch(() => undefined) });
  if (can('users.update') && !self && u.status === 'ACTIVE') actions.push({ label: 'Deactivate account', icon: <PowerOff />, onSelect: () => setConfirm('deactivate') });
  if (can('users.update') && !self && u.status === 'DEACTIVATED') actions.push({ label: 'Reactivate account', icon: <Power />, onSelect: () => setConfirm('activate') });
  if (can('users.delete') && !self) actions.push({ label: 'Delete person', icon: <Trash2 />, tone: 'danger', onSelect: () => setConfirm('delete') });

  return (
    <>
      <PageHeader kanji="仲間" kanjiMeaning="Comrade" back={{ href: '/users', label: 'All people' }} title={u.fullName} description={self ? 'This is you.' : undefined} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <UserProfileCard
            user={u}
            actions={
              actions.length > 0 && (
                <Dropdown label="Account actions" trigger={<span className="flex size-9 items-center justify-center rounded-md border border-line-strong"><MoreHorizontal className="size-4" aria-hidden /></span>} items={actions} />
              )
            }
          />
          {can('users.update') && (
            <section className="glow-frame rounded-xl border border-line bg-surface p-6 shadow-card" aria-labelledby="edit-heading">
              <h2 id="edit-heading" className="mb-5 font-medium">Details and role</h2>
              <EditUserForm key={u.updatedAt} user={u} onSaved={refresh} />
            </section>
          )}
        </div>
        <aside className="space-y-6">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-card">
            {[
              ['Documents', formatNumber(u.documentCount)],
              ['Email', u.emailVerified ? 'Verified' : 'Unverified'],
              ['Last sign-in', u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'],
              ['Joined', formatDateTime(u.createdAt)],
            ].map(([label, value]) => (
              <div key={label} className="bg-surface p-4">
                <dt className="text-xs text-ink-3">{label}</dt>
                <dd className="mt-1 text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {can('activity.read') && (
            <section className="glow-frame rounded-xl border border-line bg-surface p-5 shadow-card" aria-labelledby="ua-heading">
              <h2 id="ua-heading" className="mb-4 font-medium">Recent activity</h2>
              <UserActivity id={u.id} />
            </section>
          )}
        </aside>
      </div>
      <ConfirmationDialog
        open={confirm === 'deactivate' || confirm === 'activate'}
        title={confirm === 'deactivate' ? `Deactivate ${u.fullName}?` : `Reactivate ${u.fullName}?`}
        description={confirm === 'deactivate' ? 'They will be signed out everywhere and cannot sign in until reactivated. Their documents are kept.' : 'They will be able to sign in again with their existing password.'}
        confirmLabel={confirm === 'deactivate' ? 'Deactivate' : 'Reactivate'}
        tone={confirm === 'deactivate' ? 'danger' : 'primary'}
        pending={setStatus.isPending}
        onConfirm={() => confirm && confirm !== 'delete' && void setStatus.run(confirm).catch(close)}
        onCancel={close}
      />
      <DeleteConfirmation
        open={confirm === 'delete'}
        resource="person"
        name={u.fullName}
        confirmText={u.email}
        consequence={`Their account and ${u.documentCount} owned document(s) will be permanently deleted.`}
        pending={remove.isPending}
        onConfirm={() => void remove.run().catch(close)}
        onCancel={close}
      />
    </>
  );
}

export function UserDetailView({ id }: { id: string }) {
  return (
    <RequirePermission permission="users.read">
      <PageContainer>
        <UserDetailContent id={id} />
      </PageContainer>
    </RequirePermission>
  );
}
