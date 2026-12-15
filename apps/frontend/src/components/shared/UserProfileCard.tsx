import { Mail, Briefcase, Building2, Clock } from 'lucide-react';
import type { UserDetail } from '@vellum/shared';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/format';
import { StatusBadge } from './badges';

export function UserProfileCard({ user, actions }: { user: UserDetail; actions?: React.ReactNode }) {
  const rows = [
    { icon: Mail, label: 'Email', value: user.email },
    { icon: Briefcase, label: 'Job title', value: user.jobTitle },
    { icon: Building2, label: 'Department', value: user.department },
    { icon: Clock, label: 'Time zone', value: user.timezone },
  ].filter((r) => r.value);

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
      <div className="speed-lines h-24 border-b border-line bg-accent-gradient opacity-90" />
      <div className="px-6 pb-6">
        <Avatar name={user.fullName} src={user.avatarUrl} size="xl" className="-mt-12 ring-4" />
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-medium tracking-tight">{user.fullName}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone="accent">{user.role.name}</Badge>
              <StatusBadge status={user.status} />
            </div>
          </div>
          {actions}
        </div>
        {user.bio && <p className="mt-4 text-sm text-ink-2">{user.bio}</p>}
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">
          {rows.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-2.5 text-sm">
              <Icon aria-hidden className="size-4 shrink-0 text-ink-3" />
              <dt className="sr-only">{label}</dt>
              <dd className="truncate text-ink-2">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 border-t border-line pt-4 text-xs text-ink-3">
          Member since {formatDate(user.createdAt)} · {user.documentCount} document{user.documentCount === 1 ? '' : 's'}
        </p>
      </div>
    </section>
  );
}
