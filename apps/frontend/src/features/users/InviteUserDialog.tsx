'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { FormProvider } from 'react-hook-form';
import { FIELD_LIMITS, type UserSummary } from '@vellum/shared';
import { userCreateSchema, type UserCreateInput } from '@vellum/shared/schemas';
import { Modal } from '@/components/feedback/Modal';
import { useToast } from '@/components/feedback/Toast';
import { FormError, FormInput, FormSelect } from '@/components/forms';
import { Button } from '@/components/ui/Button';
import { invalidateQueries, useApiQuery } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { api } from '@/lib/api/client';
import { ROLES_KEY, USERS_KEY, fetchRoles } from './api';

const EMPTY: UserCreateInput = { email: '', firstName: '', lastName: '', roleId: '', jobTitle: '', department: '' };

export function InviteUserDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const roles = useApiQuery(open ? ROLES_KEY : null, fetchRoles);
  const submit = useCallback(
    async (values: UserCreateInput) => {
      const user = await api.post<UserSummary>('/users', values);
      invalidateQueries(USERS_KEY, 'dashboard', ROLES_KEY);
      toast.success(`Invitation sent to ${user.email}`);
      onClose();
      router.push(`/users/${user.id}`);
    },
    [onClose, router, toast],
  );
  const { form, onSubmit } = useZodForm(userCreateSchema, { defaultValues: EMPTY }, submit);
  const { reset } = form;
  useEffect(() => {
    if (!open) reset(EMPTY);
  }, [open, reset]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite a person"
      description="They'll get an email with a link to set their password. The link expires in 72 hours."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="invite-form" loading={form.formState.isSubmitting}>Send invitation</Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="invite-form" onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormInput name="firstName" label="First name" required />
            <FormInput name="lastName" label="Last name" required />
          </div>
          <FormInput name="email" label="Email" type="email" required />
          <FormSelect name="roleId" label="Role" required placeholder={roles.isLoading ? 'Loading roles…' : 'Choose a role'} options={(roles.data ?? []).map((r) => ({ value: r.id, label: r.name }))} />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormInput name="jobTitle" label="Job title" maxLength={FIELD_LIMITS.jobTitleMax} />
            <FormInput name="department" label="Department" maxLength={FIELD_LIMITS.departmentMax} />
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
