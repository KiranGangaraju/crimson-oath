import type { ReactNode } from 'react';
import type { Theme } from '@/config/theme';
import type { Scene } from '@/lib/appearance';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { DashboardLayout } from './DashboardLayout';

/** Everything behind sign-in: session bootstrap, then the dashboard shell. */
export function AppLayout({ children, theme, scene, sidebarCollapsed = false }: { children: ReactNode; theme: Theme; scene: Scene; sidebarCollapsed?: boolean }) {
  return (
    <AuthProvider>
      <DashboardLayout theme={theme} scene={scene} sidebarCollapsed={sidebarCollapsed}>
        {children}
      </DashboardLayout>
    </AuthProvider>
  );
}
