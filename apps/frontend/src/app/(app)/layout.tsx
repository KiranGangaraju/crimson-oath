import type { ReactNode } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { getScene, getSidebarCollapsed, getTheme } from '@/lib/theme';

export default async function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const [theme, scene, sidebarCollapsed] = await Promise.all([getTheme(), getScene(), getSidebarCollapsed()]);
  return (
    <AppLayout theme={theme} scene={scene} sidebarCollapsed={sidebarCollapsed}>
      {children}
    </AppLayout>
  );
}
