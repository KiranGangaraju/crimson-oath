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
            <p className="mb-2 px-3 text-[11px] font-medium tracking-[0.14em] text-ink-3 uppercase">{section}</p>
            <ul className="space-y-0.5">
              {items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors',
                        active ? 'bg-surface font-medium text-ink shadow-card' : 'text-ink-2 hover:bg-sunken hover:text-ink',
                      )}
                    >
                      <Icon aria-hidden className={cn('size-4', active ? 'text-accent-text' : 'text-ink-3 group-hover:text-ink-2')} />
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
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-canvas px-4 py-6 lg:flex">
      <Logo className="mb-10 px-2" />
      <NavLinks />
      <p className="mt-auto px-3 text-xs text-ink-3">Files are scanned, verified and stored privately.</p>
    </aside>
  );
}
