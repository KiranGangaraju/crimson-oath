'use client';

import { ArrowUpRight, Mail, MailOpen, Trash2 } from 'lucide-react';
import type { NotificationItem } from '@vellum/shared';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative } from '@/lib/format';
import { TypeIcon, typeMeta } from './notification-meta';

/** The glowing accent dot that marks an unread notification. */
export function UnreadDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('size-2.5 shrink-0 animate-pop rounded-full bg-accent-gradient shadow-[0_0_0_3px_var(--accent-soft),0_0_12px_var(--glow)]', className)} />
  );
}

export interface NotificationRowProps {
  item: NotificationItem;
  onOpen: (item: NotificationItem) => void;
  onToggle: (item: NotificationItem) => void;
  onDelete?: (item: NotificationItem) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function NotificationRow({ item, onOpen, onToggle, onDelete, disabled, compact }: NotificationRowProps) {
  const meta = typeMeta(item.type);
  const unread = !item.read;
  return (
    <div
      className={cn(
        'group relative flex items-start gap-3 rounded-xl transition-colors',
        compact ? 'p-2.5' : 'p-3 sm:p-4',
        unread ? 'bg-accent-soft/60 hover:bg-accent-soft' : 'hover:bg-sunken',
      )}
    >
      {unread && <span aria-hidden className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-accent-gradient" />}
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left"
        aria-label={`${unread ? 'Unread: ' : ''}${item.title}${item.link ? ', open' : ''}`}
      >
        <TypeIcon type={item.type} size={compact ? 'sm' : 'md'} />
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-2">
            <span className={cn('min-w-0 flex-1 text-sm leading-5', unread ? 'font-semibold text-ink' : 'text-ink-2', compact ? 'line-clamp-2' : 'line-clamp-3')}>
              {item.title}
            </span>
            {item.link && !compact && <ArrowUpRight aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" />}
          </span>
          {item.body && <span className={cn('mt-0.5 block text-[13px] leading-5 whitespace-pre-line text-ink-3', compact ? 'line-clamp-1' : 'line-clamp-3')}>{item.body}</span>}
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
            {item.actor && (
              <span className="inline-flex items-center gap-1.5">
                <Avatar name={item.actor.fullName} src={item.actor.avatarUrl} size="xs" />
                <span className="max-w-40 truncate text-ink-2">{item.actor.fullName}</span>
              </span>
            )}
            {item.actor && <span aria-hidden>·</span>}
            <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)} suppressHydrationWarning>
              {formatRelative(item.createdAt)}
            </time>
            {!compact && (
              <>
                <span aria-hidden>·</span>
                <span>{meta.short}</span>
              </>
            )}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {unread && <UnreadDot className="mr-1" />}
        <IconButton
          size="sm"
          label={unread ? `Mark "${item.title}" as read` : `Mark "${item.title}" as unread`}
          icon={unread ? <MailOpen className="size-4" /> : <Mail className="size-4" />}
          onClick={() => onToggle(item)}
          disabled={disabled}
          className="rounded-lg opacity-100 sm:opacity-60 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        />
        {onDelete && (
          <IconButton
            size="sm"
            tone="danger"
            label={`Delete "${item.title}"`}
            icon={<Trash2 className="size-4" />}
            onClick={() => onDelete(item)}
            disabled={disabled}
            className="rounded-lg opacity-100 sm:opacity-60 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          />
        )}
      </div>
    </div>
  );
}
