'use client';

import { LogOut, Palette, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/ui/Avatar';
import { Dropdown } from '@/components/ui/Dropdown';
import { Logo } from '@/components/shared/Logo';
import { ThemeToggle, type Theme } from '@/components/shared/ThemeToggle';
import { useAuth } from '@/features/auth/AuthProvider';
import { ScenePicker } from '@/features/appearance/ScenePicker';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import type { Scene } from '@/lib/appearance';
import { MobileNavigation } from './MobileNavigation';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function Header({ theme, scene }: { theme: Theme; scene: Scene }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4 lg:pl-0">
      <div className="flex h-16 items-center gap-3 rounded-lg border border-line bg-surface px-3 shadow-card sm:px-5">
        <MobileNavigation />
        <Logo className="lg:hidden" />
        <p className="hidden text-sm text-ink-2 lg:block" suppressHydrationWarning>
          {greeting()}, <span className="font-semibold text-ink">{user.firstName}</span>
          <span aria-hidden className="text-accent"> ⚔</span>
        </p>
        <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
          <NotificationBell />
          <ScenePicker initial={scene} />
          <ThemeToggle initial={theme} />
          <Dropdown
            label="Account menu"
            trigger={
              <span className="flex items-center gap-2.5 rounded-xl py-1 pr-2 pl-1">
                <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
                <span className="hidden text-left sm:block">
                  <span className="block text-sm leading-4 font-semibold text-ink">{user.fullName}</span>
                  <span className="block text-xs leading-4 text-ink-3">{user.role.name}</span>
                </span>
              </span>
            }
            items={[
              { label: 'Your profile', icon: <UserRound />, onSelect: () => router.push('/profile') },
              { label: 'Appearance', icon: <Palette />, onSelect: () => router.push('/profile?tab=appearance') },
              { label: 'Sign out', icon: <LogOut />, onSelect: () => void logout(), tone: 'danger' },
            ]}
          />
        </div>
      </div>
    </header>
  );
}
