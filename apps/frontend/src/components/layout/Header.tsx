'use client';

import { LogOut, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/ui/Avatar';
import { Dropdown } from '@/components/ui/Dropdown';
import { Logo } from '@/components/shared/Logo';
import { ThemeToggle, type Theme } from '@/components/shared/ThemeToggle';
import { useAuth } from '@/features/auth/AuthProvider';
import { MobileNavigation } from './MobileNavigation';

export function Header({ theme }: { theme: Theme }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-10">
      <MobileNavigation />
      <Logo className="lg:hidden" />
      <div className="ml-auto flex items-center gap-3">
        <ThemeToggle initial={theme} />
        <Dropdown
          label="Account menu"
          trigger={
            <span className="flex items-center gap-2.5 rounded-md py-1 pr-2 pl-1">
              <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
              <span className="hidden text-left sm:block">
                <span className="block text-sm leading-4 font-medium text-ink">{user.fullName}</span>
                <span className="block text-xs leading-4 text-ink-3">{user.role.name}</span>
              </span>
            </span>
          }
          items={[
            { label: 'Your profile', icon: <UserRound />, onSelect: () => router.push('/profile') },
            { label: 'Sign out', icon: <LogOut />, onSelect: () => void logout(), tone: 'danger' },
          ]}
        />
      </div>
    </header>
  );
}
