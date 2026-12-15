import type { Metadata } from 'next';
import { RolesManager } from '@/features/roles/RolesManager';

export const metadata: Metadata = { title: 'Roles' };

export default function RolesPage() {
  return <RolesManager />;
}
