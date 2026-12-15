import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { NotificationsCenter } from '@/features/notifications/NotificationsCenter';

export const metadata: Metadata = { title: 'Notifications' };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <NotificationsCenter />
    </Suspense>
  );
}
