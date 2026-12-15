'use client';

import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { registerSchema, type RegisterInput } from '@vellum/shared/schemas';
import { FormActions, FormCheckbox, FormError, FormInput, FormPassword, FormSubmitButton } from '@/components/forms';
import { api } from '@/lib/api/client';
import { AuthHeading } from './AuthHeading';
import { useAuthForm } from './useAuthForm';

export function RegisterForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const submit = useCallback(async ({ confirmPassword: _confirm, ...values }: RegisterInput) => {
    await api.post('/auth/register', values);
    setSentTo(values.email);
  }, []);
  const { form, onSubmit } = useAuthForm(
    registerSchema,
    { firstName: '', lastName: '', email: '', password: '', confirmPassword: '', acceptTerms: false },
    submit,
  );

  if (sentTo) {
    return (
      <div role="status">
        <div className="mb-6 flex size-12 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <MailCheck className="size-6" aria-hidden />
        </div>
        <AuthHeading
          title="Check your inbox"
          description={
            <>
              If <strong className="text-ink">{sentTo}</strong> can be registered, we&apos;ve sent a link to verify it. The link expires in 24 hours.
            </>
          }
        />
        <Link href="/login" className="text-sm font-medium text-accent-text hover:underline">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title="Create your account" description="It takes a minute. You'll verify your email next." />
      <FormProvider {...form}>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormInput name="firstName" label="First name" autoComplete="given-name" required autoFocus />
            <FormInput name="lastName" label="Last name" autoComplete="family-name" required />
          </div>
          <FormInput name="email" label="Work email" type="email" autoComplete="email" required />
          <FormPassword name="password" label="Password" autoComplete="new-password" showStrength required hint="At least 12 characters with upper- and lowercase letters and a number." />
          <FormPassword name="confirmPassword" label="Confirm password" autoComplete="new-password" required />
          <FormCheckbox
            name="acceptTerms"
            label={
              <>
                I agree to the{' '}
                <Link href="/terms" target="_blank" className="text-accent-text underline">
                  terms of use
                </Link>
              </>
            }
          />
          <FormActions align="stretch">
            <FormSubmitButton size="lg">Create account</FormSubmitButton>
          </FormActions>
        </form>
      </FormProvider>
      <p className="mt-8 text-center text-sm text-ink-3">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-accent-text hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
