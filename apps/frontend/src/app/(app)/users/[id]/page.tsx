import type { Metadata } from 'next';
import { UserDetailView } from '@/features/users/UserDetailView';

export const metadata: Metadata = { title: 'Person' };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <UserDetailView key={id} id={id} />;
}
