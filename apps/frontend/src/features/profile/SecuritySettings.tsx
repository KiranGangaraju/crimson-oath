'use client';

import { Laptop, LogOut } from 'lucide-react';
import { useCallback, useState } from 'react';
import { FormProvider, type UseFormReturn } from 'react-hook-form';
import type { SessionInfo } from '@vellum/shared';
import { changePasswordSchema, type ChangePasswordInput } from '@vellum/shared/schemas';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { useToast } from '@/components/feedback/Toast';
import { FormActions, FormError, FormPassword, FormSubmitButton } from '@/components/forms';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useZodForm } from '@/hooks/useZodForm';
import { api } from '@/lib/api/client';
import { describeDevice, formatDateTime, formatRelative } from '@/lib/format';

const SESSIONS_KEY = 'auth:sessions';
const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

function ChangePasswordForm() {
  const { user } = useAuth();
  const toast = useToast();
  const submit = useCallback(
    async ({ currentPassword, newPassword }: ChangePasswordInput, form: UseFormReturn<ChangePasswordInput>) => {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      form.reset(EMPTY);
      toast.success('Password changed. Other devices were signed out.');
    },
    [toast],
  );
  const { form, onSubmit } = useZodForm(changePasswordSchema, { defaultValues: EMPTY }, submit);
  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="max-w-md space-y-5">
        <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
        <FormError />
        <FormPassword name="currentPassword" label="Current password" required />
        <FormPassword name="newPassword" label="New password" autoComplete="new-password" showStrength required />
        <FormPassword name="confirmPassword" label="Confirm new password" autoComplete="new-password" required />
        <FormActions align="start">
          <FormSubmitButton>Change password</FormSubmitButton>
        </FormActions>
      </form>
    </FormProvider>
  );
}

function Sessions() {
  const sessions = useApiQuery(SESSIONS_KEY, (signal) => api.get<SessionInfo[]>('/auth/sessions', { signal }));
  const [confirmAll, setConfirmAll] = useState(false);
  const revoke = useApiMutation(useCallback((id: string) => api.delete(`/auth/sessions/${id}`), []), { successMessage: 'Device signed out', invalidate: [SESSIONS_KEY] });
  const revokeOthers = useApiMutation(useCallback(() => api.post<{ revoked: number }>('/auth/sessions/revoke-others'), []), {
    successMessage: (r) => `Signed out ${r.revoked} other device${r.revoked === 1 ? '' : 's'}`,
    invalidate: [SESSIONS_KEY],
    onSuccess: () => setConfirmAll(false),
  });

  if (sessions.error) return <ErrorState error={sessions.error} onRetry={sessions.refetch} />;
  if (!sessions.data) return <LoadingState rows={2} />;
  const others = sessions.data.filter((s) => !s.current).length;

  return (
    <div>
      <ul className="divide-y divide-line rounded-lg border border-line">
        {sessions.data.map((s) => (
          <li key={s.id} className="flex items-center gap-4 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-sunken text-ink-3">
              <Laptop className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {describeDevice(s.userAgent)} {s.current && <Badge tone="success">This device</Badge>}
              </p>
              <p className="text-xs text-ink-3">
                {s.ipAddress ?? 'Unknown location'} · active {formatRelative(s.lastUsedAt)} · signed in {formatDateTime(s.createdAt)}
              </p>
            </div>
            {!s.current && (
              <Button variant="ghost" size="sm" onClick={() => void revoke.run(s.id).catch(() => undefined)} disabled={revoke.isPending}>
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others > 0 && (
        <Button className="mt-4" variant="secondary" icon={<LogOut className="size-4" />} onClick={() => setConfirmAll(true)}>
          Sign out all other devices
        </Button>
      )}
      <ConfirmationDialog
        open={confirmAll}
        title="Sign out other devices?"
        description={`This ends ${others} other session${others === 1 ? '' : 's'}. You'll stay signed in here.`}
        confirmLabel="Sign out others"
        tone="danger"
        pending={revokeOthers.isPending}
        onConfirm={() => void revokeOthers.run().catch(() => undefined)}
        onCancel={() => setConfirmAll(false)}
      />
    </div>
  );
}

export function SecuritySettings() {
  return (
    <div className="space-y-10">
      <section aria-labelledby="pw-heading">
        <h2 id="pw-heading" className="mb-1 font-medium">Password</h2>
        <p className="mb-5 text-[13px] text-ink-3">Changing it signs out your other devices.</p>
        <ChangePasswordForm />
      </section>
      <section aria-labelledby="sessions-heading">
        <h2 id="sessions-heading" className="mb-1 font-medium">Where you&apos;re signed in</h2>
        <p className="mb-5 text-[13px] text-ink-3">Sign out anything you don&apos;t recognise.</p>
        <Sessions />
      </section>
    </div>
  );
}
