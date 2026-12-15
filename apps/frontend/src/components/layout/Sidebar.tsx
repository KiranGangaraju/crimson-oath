'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { NAV_ITEMS } from '@/config/navigation';
import { useAuth } from '@/features/auth/AuthProvider';
import { Logo } from '@/components/shared/Logo';
import { SIDEBAR_COOKIE } from '@/lib/appearance';
import { cn } from '@/lib/cn';

export function isActive(pathname: string, href: string): boolean {
  if (href === '/documents') return pathname === '/documents' || (pathname.startsWith('/documents/') && !pathname.startsWith('/documents/categories'));
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Primary navigation, filtered to what the user's permissions allow. Collapsed, it shows icons only. */
export function NavLinks({ onNavigate, collapsed = false, id }: { onNavigate?: () => void; collapsed?: boolean; id?: string }) {
  const pathname = usePathname();
  const { can } = useAuth();
  const visible = NAV_ITEMS.filter((item) => !item.permission || can(item.permission));
  const sections = ['Workspace', 'Administration'] as const;

  return (
    <nav id={id} aria-label="Main" className={collapsed ? 'space-y-4' : 'space-y-5'}>
      {sections.map((section) => {
        const items = visible.filter((i) => i.section === section);
        if (!items.length) return null;
        return (
          <div key={section}>
            {collapsed ? (
              <p className="mx-auto mb-2 h-px w-6 bg-line-strong" role="presentation">
                <span className="sr-only">{section}</span>
              </p>
            ) : (
              <p className="mb-2 px-3 text-[10.5px] font-semibold tracking-[0.18em] text-ink-3 uppercase">{section}</p>
            )}
            <ul className="space-y-1">
              {items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      title={collapsed ? label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group relative flex h-10 items-center gap-3 rounded-md text-sm font-semibold tracking-wide uppercase transition-all duration-200',
                        collapsed ? 'justify-center px-0' : 'px-3',
                        active
                          ? 'blade-sm bg-accent-gradient text-white shadow-glow'
                          : cn('text-ink-2 hover:bg-accent-soft hover:text-ink', !collapsed && 'hover:translate-x-1'),
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                          active ? 'bg-white/20' : 'bg-surface-2 text-ink-3 group-hover:text-accent-text',
                        )}
                      >
                        <Icon aria-hidden className="size-4" />
                      </span>
                      <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/** Desktop sidebar. It can collapse to an icon rail; the choice is kept in a cookie so the server renders it the same way. */
export function Sidebar({ initialCollapsed = false }: { initialCollapsed?: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax`;
  };
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside className={cn('sticky top-0 hidden h-dvh shrink-0 p-3 transition-[width] duration-300 lg:block', collapsed ? 'w-[5.5rem]' : 'w-72')}>
      <div className={cn('glow-frame flex h-full flex-col rounded-lg border border-line bg-surface py-5 shadow-card', collapsed ? 'px-2' : 'px-4')}>
        <div className={cn('mb-7 flex shrink-0 gap-2', collapsed ? 'flex-col items-center' : 'items-center justify-between pl-2')}>
          <Logo compact={collapsed} />
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-controls="sidebar-nav"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex size-8 items-center justify-center rounded-sm text-ink-3 transition-colors hover:bg-accent-soft hover:text-accent-text focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
          >
            <ToggleIcon className="size-[18px]" aria-hidden />
          </button>
        </div>

        {/* Only the links scroll, so the motto card below is never pushed out of view on short screens. */}
        <div className="-mx-1 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-1 pb-2">
          <NavLinks id="sidebar-nav" collapsed={collapsed} />
        </div>

        {collapsed ? (
          <p lang="ja" title="覚悟を決めろ — “Steel your resolve.”" className="mx-auto mt-3 shrink-0 font-kanji text-lg leading-tight font-black text-accent-text [writing-mode:vertical-rl]">
            覚悟
          </p>
        ) : (
          <div className="halftone relative mt-3 shrink-0 overflow-hidden rounded-md border border-line bg-surface-2 px-4 py-3">
            <p lang="ja" className="font-kanji text-xl leading-tight font-black text-accent-text">覚悟を決めろ</p>
            <p className="mt-1 text-xs leading-5 text-ink-3 [@media(max-height:700px)]:hidden">“Steel your resolve.” Every file is scanned, verified and locked away.</p>
          </div>
        )}
      </div>
    </aside>
  );
}
