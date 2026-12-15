'use client';

import type { UseFormReturn } from 'react-hook-form';
import type { CurrentUser } from '@vellum/shared';
import { profileSchema, type ProfileInput } from '@vellum/shared/schemas';
import { useZodForm } from '@/hooks/useZodForm';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';

export function profileValues(user: CurrentUser): ProfileInput {
  return {
    firstName: user.firstName,
    lastName: user.lastName,
    jobTitle: user.jobTitle ?? '',
    department: user.department ?? '',
    phone: user.phone ?? '',
    bio: user.bio ?? '',
    timezone: user.timezone ?? '',
    dateOfBirth: user.dateOfBirth ?? '',
  };
}

/** Profile form seeded from the signed-in user, with an unsaved-changes guard. */
export function useProfileForm(user: CurrentUser, submit: (values: ProfileInput, form: UseFormReturn<ProfileInput, unknown, ProfileInput>) => Promise<unknown>) {
  const result = useZodForm(profileSchema, { defaultValues: profileValues(user) }, submit);
  useUnsavedChangesWarning(result.form.formState.isDirty);
  return result;
}
