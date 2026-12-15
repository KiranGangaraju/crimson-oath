import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { CalendarView } from '@/features/calendar/CalendarView';

export const metadata: Metadata = { title: 'Calendar' };

export default function CalendarPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <RequirePermission permission="calendar.read">
        <CalendarView />
      </RequirePermission>
    </Suspense>
  );
}
