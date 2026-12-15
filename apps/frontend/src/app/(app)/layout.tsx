import type { ReactNode } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { getTheme } from '@/lib/theme';

export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  return <AppLayout theme={await getTheme()}>{children}</AppLayout>;
}
