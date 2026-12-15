'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@vellum/shared/schemas';
import { FormActions, FormError, FormInput, FormSubmitButton } from '@/components/forms';
import { Alert } from '@/components/feedback/Alert';
import { api } from '@/lib/api/client';
import { AuthHeading } from './AuthHeading';
import { useAuthForm } from './useAuthForm';

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const submit = useCallback(async (values: ForgotPasswordInput) => {
    await api.post('/auth/forgot-password', values);
    setSent(true);
  }, []);
  const { form, onSubmit } = useAuthForm(forgotPasswordSchema, { email: '' }, submit);

  return (
    <>
      <AuthHeading title="Reset your password" description="Enter your account email and we'll send a reset link." />
      {sent ? (
        <Alert tone="success" title="Check your inbox">
          If an account exists for that address, a reset link is on its way. It expires in one hour.
        </Alert>
      ) : (
        <FormProvider {...form}>
          <form onSubmit={onSubmit} noValidate className="space-y-5">
            <FormError />
            <FormInput name="email" label="Email" type="email" autoComplete="email" required autoFocus />
            <FormActions align="stretch">
              <FormSubmitButton size="lg">Send reset link</FormSubmitButton>
            </FormActions>
          </form>
        </FormProvider>
      )}
      <p className="mt-8 text-center text-sm text-ink-3">
        <Link href="/login" className="font-medium text-accent-text hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
