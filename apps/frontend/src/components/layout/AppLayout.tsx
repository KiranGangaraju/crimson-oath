import type { ReactNode } from 'react';
import type { Theme } from '@/config/theme';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { DashboardLayout } from './DashboardLayout';

/** Everything behind sign-in: session bootstrap, then the dashboard shell. */
export function AppLayout({ children, theme }: { children: ReactNode; theme: Theme }) {
  return (
    <AuthProvider>
      <DashboardLayout theme={theme}>{children}</DashboardLayout>
    </AuthProvider>
  );
}
