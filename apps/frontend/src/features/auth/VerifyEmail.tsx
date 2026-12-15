'use client';

import { CircleCheck, MailX } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/data-display/EmptyState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { buttonClasses } from '@/components/ui/Button';
import { useApiQuery } from '@/hooks/useApiQuery';
import { api } from '@/lib/api/client';
import { useFragmentToken } from './useFragmentToken';

export function VerifyEmail() {
  const { token, ready } = useFragmentToken();
  const result = useApiQuery(token ? `auth:verify:${token}` : null, () => api.post('/auth/verify-email', { token }));

  if (!ready || (token && result.isLoading)) return <LoadingState label="Verifying your email" />;
  if (!token || result.error) {
    return (
      <EmptyState
        icon={<MailX />}
        title="We couldn't verify this link"
        description="It may have expired or already been used. Sign in to request a new one."
        action={<Link href="/login" className={buttonClasses('primary')}>Go to sign in</Link>}
      />
    );
  }
  return (
    <EmptyState
      icon={<CircleCheck />}
      title="Email verified"
      description="Your account is ready. Sign in to get started."
      action={<Link href="/login" className={buttonClasses('primary')}>Sign in</Link>}
    />
  );
}
