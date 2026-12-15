import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ActivityHistory } from '@/features/activity/ActivityHistory';

export const metadata: Metadata = { title: 'Activity' };

export default function ActivityPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <ActivityHistory />
    </Suspense>
  );
}
