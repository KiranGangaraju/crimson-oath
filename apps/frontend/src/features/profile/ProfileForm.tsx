'use client';

import { useCallback, useMemo } from 'react';
import { FormProvider, type UseFormReturn } from 'react-hook-form';
import { FIELD_LIMITS, type CurrentUser } from '@vellum/shared';
import type { ProfileInput } from '@vellum/shared/schemas';
import { useToast } from '@/components/feedback/Toast';
import { FormActions, FormDatePicker, FormError, FormInput, FormResetButton, FormSelect, FormSubmitButton, FormTextarea } from '@/components/forms';
import { useAuth } from '@/features/auth/AuthProvider';
import { api } from '@/lib/api/client';
import { profileValues, useProfileForm } from './useProfileForm';

const maxBirthDate = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 16);
  return d.toISOString().slice(0, 10);
};

export function ProfileForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const timezones = useMemo(() => Intl.supportedValuesOf('timeZone').map((tz) => ({ value: tz, label: tz.replaceAll('_', ' ') })), []);

  const submit = useCallback(
    async (values: ProfileInput, form: UseFormReturn<ProfileInput>) => {
      const updated = await api.patch<CurrentUser>('/profile', values);
      setUser(updated);
      form.reset(profileValues(updated));
      toast.success('Profile saved');
    },
    [setUser, toast],
  );
  const { form, onSubmit } = useProfileForm(user, submit);

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <FormError />
        <div className="grid gap-5 sm:grid-cols-2">
          <FormInput name="firstName" label="First name" autoComplete="given-name" required />
          <FormInput name="lastName" label="Last name" autoComplete="family-name" required />
          <FormInput name="jobTitle" label="Job title" autoComplete="organization-title" maxLength={FIELD_LIMITS.jobTitleMax} />
          <FormInput name="department" label="Department" maxLength={FIELD_LIMITS.departmentMax} />
          <FormInput name="phone" label="Phone" type="tel" autoComplete="tel" placeholder="+1 415 555 0100" maxLength={FIELD_LIMITS.phoneMax} />
          <FormDatePicker name="dateOfBirth" label="Date of birth" max={maxBirthDate()} hint="Optional. Never shown to others." />
        </div>
        <FormSelect name="timezone" label="Time zone" placeholder="Use my device's time zone" options={timezones} />
        <FormTextarea name="bio" label="About you" rows={4} maxLength={FIELD_LIMITS.bioMax} />
        <p className="rounded-md bg-sunken px-4 py-3 text-[13px] text-ink-2">
          Signed in as <strong className="font-medium text-ink">{user.email}</strong>. Contact an administrator to change your email.
        </p>
        <FormActions>
          <FormResetButton />
          <FormSubmitButton requireDirty>Save profile</FormSubmitButton>
        </FormActions>
      </form>
    </FormProvider>
  );
}
