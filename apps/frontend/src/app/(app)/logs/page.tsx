import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { LogsView } from '@/features/logs/LogsView';

export const metadata: Metadata = { title: 'API logs' };

export default function LogsPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <RequirePermission permission="logs.read">
        <LogsView />
      </RequirePermission>
    </Suspense>
  );
}
