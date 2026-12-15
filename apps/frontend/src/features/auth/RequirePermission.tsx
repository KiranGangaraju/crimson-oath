'use client';

import { ShieldOff } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Permission } from '@vellum/shared';
import { EmptyState } from '@/components/data-display/EmptyState';
import { buttonClasses } from '@/components/ui/Button';
import { useAuth } from './AuthProvider';

/** Hides a page the user cannot use. This is UX only — the API independently rejects the requests. */
export function RequirePermission({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can } = useAuth();
  if (can(permission)) return <>{children}</>;
  return (
    <EmptyState
      icon={<ShieldOff />}
      title="You don't have access to this page"
      description="Ask a workspace administrator if you need this permission."
      action={
        <Link href="/dashboard" className={buttonClasses('secondary')}>
          Back to overview
        </Link>
      }
    />
  );
}
