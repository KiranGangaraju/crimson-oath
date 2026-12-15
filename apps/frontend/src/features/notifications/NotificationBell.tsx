'use client';

import { Bell, BellRing, CheckCheck, ChevronRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { NotificationItem } from '@vellum/shared';
import { Button } from '@/components/ui/Button';
import { Popover, usePopoverClose } from '@/components/ui/Popover';
import { Skeleton } from '@/components/ui/Skeleton';
import { useApiMutation } from '@/hooks/useApiMutation';
import { invalidateQueries, useApiQuery } from '@/hooks/useApiQuery';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { fetchLatest, fetchUnreadCount, formatUnread, INBOX_KEYS, LATEST_KEY, markAllRead, UNREAD_KEY } from './api';
import { NotificationRow } from './NotificationRow';
import { useNotificationActions } from './useNotificationActions';

const POLL_MS = 30_000;

const subscribeVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};
const isVisible = () => document.visibilityState === 'visible';

/** Re-reads the count (and the preview, if it is showing) without blanking what is on screen. */
const refreshBell = () => invalidateQueries(UNREAD_KEY, LATEST_KEY);

function BellPanel({ count }: { count: number }) {
  const close = usePopoverClose();
  const latest = useApiQuery(LATEST_KEY, fetchLatest);
  const actions = useNotificationActions();
  const readAll = useApiMutation(markAllRead, { invalidate: INBOX_KEYS });

  const open = (item: NotificationItem) => {
    actions.open(item);
    if (item.link) close();
  };

  const items = latest.data?.data;
  return (
    <div className="flex max-h-[min(34rem,calc(100dvh-7rem))] flex-col">
      <div className="flex items-center justify-between gap-3 px-2.5 pt-1.5 pb-2.5">
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-ink">Notifications</p>
          <p className="text-xs text-ink-3" aria-live="polite">
            {count > 0 ? (
              <>
                <span className="font-semibold text-accent-text tabular">{count}</span> unread
              </>
            ) : (
              'You’re all caught up'
            )}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<CheckCheck className="size-4" />}
          disabled={count === 0}
          loading={readAll.isPending}
          onClick={() => void readAll.run().catch(() => undefined)}
        >
          Mark all read
        </Button>
      </div>
      <div className="-mx-1.5 min-h-0 flex-1 overflow-y-auto border-y border-line px-1.5 py-1.5">
        {latest.error && !items ? (
          <p role="alert" className="px-3 py-8 text-center text-sm text-danger">
            {errorMessage(latest.error)}
          </p>
        ) : !items ? (
          <div className="space-y-1 p-1" aria-label="Loading notifications" role="status">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3 p-2.5">
                <Skeleton className="size-9 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <span className="halftone mb-3 flex size-14 animate-pop items-center justify-center rounded-3xl border border-line bg-surface text-accent-text shadow-glow">
              <Sparkles className="size-6" aria-hidden />
            </span>
            <p className="font-display font-bold text-ink">Quiet as a temple garden</p>
            <p className="mt-1 text-[13px] text-ink-3">New assignments, invites and shares will land here.</p>
          </div>
        ) : (
          <ul className="stagger space-y-1" aria-label="Latest notifications">
            {items.map((item) => (
              <li key={item.id}>
                <NotificationRow item={item} compact onOpen={open} onToggle={actions.toggle} disabled={actions.pending} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <Link
        href="/notifications"
        onClick={close}
        className="group mt-1.5 flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-accent-text transition-colors hover:bg-accent-soft"
      >
        View all notifications
        <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </div>
  );
}

/** Header bell: unread badge kept fresh by polling while the tab is visible, plus a preview of the latest notifications. */
export function NotificationBell() {
  const unread = useApiQuery(UNREAD_KEY, fetchUnreadCount);
  const visible = useSyncExternalStore(subscribeVisibility, isVisible, () => true);
  const count = unread.data?.count ?? 0;

  // Poll only while the tab is visible; a hidden tab makes no requests at all.
  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(refreshBell, POLL_MS);
    return () => window.clearInterval(timer);
  }, [visible]);

  // Catch up immediately when the person comes back to the tab or window.
  const onReturn = useCallback(() => {
    if (isVisible()) refreshBell();
  }, []);
  useEffect(() => {
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [onReturn]);

  const badge = formatUnread(count);
  const label = count > 0 ? `Notifications, ${count} unread` : 'Notifications, none unread';
  const Icon = count > 0 ? BellRing : Bell;

  return (
    <Popover
      align="end"
      triggerLabel={label}
      label="Notifications"
      className="w-[min(25rem,calc(100vw-1.5rem))]"
      triggerClassName={cn(
        'relative flex size-9 items-center justify-center rounded-xl border border-line bg-surface shadow-card transition-colors hover:text-accent-text',
        count > 0 ? 'text-accent-text' : 'text-ink-2',
      )}
      trigger={
        <>
          <Icon className="size-4" aria-hidden />
          {count > 0 && (
            <span
              key={badge}
              aria-hidden
              className="absolute -top-1.5 -right-1.5 flex h-[1.125rem] min-w-[1.125rem] animate-pop items-center justify-center rounded-full bg-accent-gradient px-1 text-[10px] leading-none font-bold text-white tabular shadow-glow ring-2 ring-surface-solid"
            >
              {badge}
            </span>
          )}
        </>
      }
    >
      <BellPanel count={count} />
    </Popover>
  );
}
