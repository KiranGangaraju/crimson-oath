'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ITEMS } from '@/config/navigation';
import { useAuth } from '@/features/auth/AuthProvider';
import { Logo } from '@/components/shared/Logo';
import { cn } from '@/lib/cn';

export function isActive(pathname: string, href: string): boolean {
  if (href === '/documents') return pathname === '/documents' || (pathname.startsWith('/documents/') && !pathname.startsWith('/documents/categories'));
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Primary navigation, filtered to what the user's permissions allow. */
export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { can } = useAuth();
  const visible = NAV_ITEMS.filter((item) => !item.permission || can(item.permission));
  const sections = ['Workspace', 'Administration'] as const;

  return (
    <nav aria-label="Main" className="space-y-6">
      {sections.map((section) => {
        const items = visible.filter((i) => i.section === section);
        if (!items.length) return null;
        return (
          <div key={section}>
            <p className="mb-2 px-3 text-[10.5px] font-semibold tracking-[0.18em] text-ink-3 uppercase">{section}</p>
            <ul className="space-y-1">
              {items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group relative flex h-10 items-center gap-3 rounded-md px-3 text-sm font-semibold tracking-wide uppercase transition-all duration-200',
                        active
                          ? 'blade-sm bg-accent-gradient text-white shadow-glow'
                          : 'text-ink-2 hover:translate-x-1 hover:bg-accent-soft hover:text-ink',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-7 items-center justify-center rounded-lg transition-colors',
                          active ? 'bg-white/20' : 'bg-surface-2 text-ink-3 group-hover:text-accent-text',
                        )}
                      >
                        <Icon aria-hidden className="size-4" />
                      </span>
                      {label}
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

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 p-3 lg:block">
      <div className="glow-frame flex h-full flex-col overflow-y-auto rounded-lg border border-line bg-surface px-4 py-6 shadow-card">
        <Logo className="mb-9 px-2" />
        <NavLinks />
        <div className="halftone relative mt-auto overflow-hidden rounded-2xl border border-line bg-surface-2 p-4">
          <p lang="ja" className="font-kanji text-xl font-black text-accent-text">覚悟を決めろ</p>
          <p className="mt-1 text-xs leading-5 text-ink-3">“Steel your resolve.” Every file is scanned, verified and locked away.</p>
        </div>
      </div>
    </aside>
  );
}
