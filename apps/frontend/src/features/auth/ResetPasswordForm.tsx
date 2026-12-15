'use client';

import { KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { FormProvider } from 'react-hook-form';
import { resetPasswordSchema, type ResetPasswordInput } from '@vellum/shared/schemas';
import { EmptyState } from '@/components/data-display/EmptyState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { FormActions, FormError, FormPassword, FormSubmitButton } from '@/components/forms';
import { buttonClasses } from '@/components/ui/Button';
import { useApiQuery } from '@/hooks/useApiQuery';
import { api } from '@/lib/api/client';
import { AuthHeading } from './AuthHeading';
import { useAuthForm } from './useAuthForm';
import { useFragmentToken } from './useFragmentToken';

interface TokenInfo {
  purpose: 'reset' | 'invitation';
  firstName: string;
  email: string;
}

export function ResetPasswordForm() {
  const { token, ready } = useFragmentToken();
  const router = useRouter();
  const info = useApiQuery(token ? `auth:inspect:${token}` : null, () => api.post<TokenInfo>('/auth/reset-password/inspect', { token }));

  const submit = useCallback(
    async ({ password }: ResetPasswordInput) => {
      await api.post('/auth/reset-password', { token, password });
      router.replace('/login?reset=1');
    },
    [token, router],
  );
  const { form, onSubmit } = useAuthForm(resetPasswordSchema, { password: '', confirmPassword: '' }, submit);

  if (!ready || (token && info.isLoading)) return <LoadingState label="Checking your link" />;
  if (!token || info.error || !info.data) {
    return (
      <EmptyState
        icon={<KeyRound />}
        title="This link is invalid or has expired"
        description="Links work once and expire after a short time. Request a fresh one to continue."
        action={<Link href="/forgot-password" className={buttonClasses('primary')}>Request a new link</Link>}
      />
    );
  }

  const invitation = info.data.purpose === 'invitation';
  return (
    <>
      <AuthHeading
        title={invitation ? `Welcome, ${info.data.firstName}` : 'Choose a new password'}
        description={invitation ? `Set a password to activate ${info.data.email}.` : `For ${info.data.email}. You'll be signed out everywhere else.`}
      />
      <FormProvider {...form}>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          {/* Lets password managers associate the new password with the right account. */}
          <input type="email" name="username" autoComplete="username" value={info.data.email} readOnly hidden />
          <FormError />
          <FormPassword name="password" label="New password" autoComplete="new-password" showStrength required />
          <FormPassword name="confirmPassword" label="Confirm password" autoComplete="new-password" required />
          <FormActions align="stretch">
            <FormSubmitButton size="lg">{invitation ? 'Activate account' : 'Update password'}</FormSubmitButton>
          </FormActions>
        </form>
      </FormProvider>
    </>
  );
}
