'use client';

import { ShieldCheck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/shared/badges';
import { Badge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDate } from '@/lib/format';
import { AvatarEditor } from './AvatarEditor';
import { ProfileForm } from './ProfileForm';
import { SecuritySettings } from './SecuritySettings';

export function ProfileView() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'profile' | 'security'>('profile');
  return (
    <PageContainer width="narrow">
      <PageHeader eyebrow="Account" title="Your profile" description="How you appear to colleagues, and how you sign in." />
      <div className="glow-frame rounded-xl border border-line bg-surface p-5 shadow-card sm:p-8">
        <div className="mb-8 flex flex-col gap-5 border-b border-line pb-8 sm:flex-row sm:items-center sm:justify-between">
          <AvatarEditor />
          <div className="flex flex-wrap gap-2 text-[13px] sm:flex-col sm:items-end">
            <Badge tone="accent">{user.role.name}</Badge>
            <StatusBadge status={user.status} />
            <span className="text-ink-3">Member since {formatDate(user.createdAt)}</span>
          </div>
        </div>
        <Tabs
          label="Profile sections"
          value={tab}
          onChange={setTab}
          items={[
            { key: 'profile', label: 'Personal details', icon: <UserRound className="size-4" />, content: <ProfileForm /> },
            { key: 'security', label: 'Security', icon: <ShieldCheck className="size-4" />, content: <SecuritySettings /> },
          ]}
        />
      </div>
    </PageContainer>
  );
}
