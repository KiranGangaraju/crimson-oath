'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { ERROR_CODES, type CurrentUser } from '@vellum/shared';
import { loginSchema, type LoginInput } from '@vellum/shared/schemas';
import { FormActions, FormError, FormInput, FormPassword, FormSubmitButton } from '@/components/forms';
import { Alert } from '@/components/feedback/Alert';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/feedback/Toast';
import { api } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import { invalidateQueries } from '@/hooks/useApiQuery';
import { AuthHeading } from './AuthHeading';
import { safeNext, useAuthForm } from './useAuthForm';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const submit = useCallback(
    async (values: LoginInput) => {
      setUnverifiedEmail(null);
      try {
        await api.post<CurrentUser>('/auth/login', values);
      } catch (error) {
        if (isApiError(error) && error.code === ERROR_CODES.EMAIL_NOT_VERIFIED) setUnverifiedEmail(values.email);
        throw error;
      }
      invalidateQueries('');
      router.replace(safeNext(params.get('next')));
    },
    [router, params],
  );
  const { form, onSubmit } = useAuthForm(loginSchema, { email: '', password: '' }, submit);

  const resend = async () => {
    if (!unverifiedEmail || resending) return;
    setResending(true);
    try {
      await api.post('/auth/resend-verification', { email: unverifiedEmail });
      toast.success('If the account needs verifying, a new link is on its way.');
    } catch {
      toast.error('We could not resend the link. Try again shortly.');
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <AuthHeading title="Welcome back" description="Sign in to your workspace." />
      {params.get('reset') === '1' && (
        <Alert tone="success" className="mb-5">
          Your password was updated. Sign in with your new password.
        </Alert>
      )}
      <FormProvider {...form}>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <FormError />
          {unverifiedEmail && (
            <Alert
              tone="info"
              action={
                <Button size="sm" variant="secondary" onClick={() => void resend()} loading={resending}>
                  Resend link
                </Button>
              }
            >
              Check your inbox for the verification link.
            </Alert>
          )}
          <FormInput name="email" label="Email" type="email" autoComplete="email" required autoFocus />
          <FormPassword
            name="password"
            label="Password"
            required
            labelAside={
              <Link href="/forgot-password" className="rounded-sm text-[13px] text-accent-text hover:underline">
                Forgot password?
              </Link>
            }
          />
          <FormActions align="stretch">
            <FormSubmitButton size="lg">Sign in</FormSubmitButton>
          </FormActions>
        </form>
      </FormProvider>
      <p className="mt-8 text-center text-sm text-ink-3">
        New to Crimson Oath?{' '}
        <Link href="/register" className="rounded-sm font-medium text-accent-text hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
