import type { ReactNode } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { getScene, getTheme } from '@/lib/theme';

export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const [theme, scene] = await Promise.all([getTheme(), getScene()]);
  return (
    <AppLayout theme={theme} scene={scene}>
      {children}
    </AppLayout>
  );
}
