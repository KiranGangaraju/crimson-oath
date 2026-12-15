import Link from 'next/link';
import { ACTIVITY_LABELS, type ActivityEntry } from '@vellum/shared';
import { Avatar } from '@/components/ui/Avatar';
import { formatDateTime, formatRelative } from '@/lib/format';

/** One activity entry as a readable sentence: "<actor> <verb> <subject>", with time and source. */
export function ActivityItem({ entry, compact }: { entry: ActivityEntry; compact?: boolean }) {
  const actor = entry.actor?.fullName ?? 'A deleted user';
  const verb = ACTIVITY_LABELS[entry.action] ?? entry.action;
  const subject = entry.entityLabel;
  const linkable = entry.entityType === 'document' && entry.entityId && entry.action !== 'document.deleted';

  return (
    <div className="flex gap-3 py-3">
      <div className="absolute left-0">
        <Avatar name={actor} src={entry.actor?.avatarUrl} size="sm" className="ring-4 ring-surface" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-5 text-ink-2">
          <span className="font-medium text-ink">{actor}</span> {verb}{' '}
          {subject &&
            (linkable ? (
              <Link href={`/documents/${entry.entityId}`} className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-accent">
                {subject}
              </Link>
            ) : (
              <span className="font-medium text-ink">{subject}</span>
            ))}
        </p>
        <p className="mt-0.5 text-xs text-ink-3">
          <time dateTime={entry.createdAt} title={formatDateTime(entry.createdAt)}>
            {formatRelative(entry.createdAt)}
          </time>
          {!compact && entry.ipAddress && <span className="font-mono"> · {entry.ipAddress}</span>}
        </p>
      </div>
    </div>
  );
}
