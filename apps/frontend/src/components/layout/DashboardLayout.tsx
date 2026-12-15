import type { ReactNode } from 'react';
import type { Theme } from '@/config/theme';
import type { Scene } from '@/lib/appearance';
import { SceneBackdrop } from '@/components/shared/SceneBackdrop';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

/** Authenticated shell: floating glass sidebar on desktop, drawer navigation on mobile, scenery behind. */
export function DashboardLayout({ children, theme, scene, sidebarCollapsed = false }: { children: ReactNode; theme: Theme; scene: Scene; sidebarCollapsed?: boolean }) {
  return (
    <div className="relative flex min-h-dvh">
      <SceneBackdrop />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-surface-solid focus:px-4 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <Sidebar initialCollapsed={sidebarCollapsed} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header theme={theme} scene={scene} />
        <main id="main" className="flex-1 animate-fade-in" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
