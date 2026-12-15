import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ProfileView } from '@/features/profile/ProfileView';

export const metadata: Metadata = { title: 'Profile' };

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingState rows={4} />}>
      <ProfileView />
    </Suspense>
  );
}
