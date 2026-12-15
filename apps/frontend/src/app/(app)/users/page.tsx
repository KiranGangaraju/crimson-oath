import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { UsersList } from '@/features/users/UsersList';

export const metadata: Metadata = { title: 'People' };

export default function UsersPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <UsersList />
    </Suspense>
  );
}
