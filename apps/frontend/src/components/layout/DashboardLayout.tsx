import type { ReactNode } from 'react';
import type { Theme } from '@/config/theme';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

/** Authenticated shell: persistent sidebar on desktop, drawer navigation on mobile. */
export function DashboardLayout({ children, theme }: { children: ReactNode; theme: Theme }) {
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header theme={theme} />
        <main id="main" className="flex-1 animate-fade-in" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
