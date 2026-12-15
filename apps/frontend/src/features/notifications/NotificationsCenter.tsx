'use client';

import { CountUp } from '@/components/ui/CountUp';
import { BellDot, BellRing, CheckCheck, Eraser, Filter, Inbox, PartyPopper } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Tabs } from '@/components/ui/Tabs';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { formatNumber } from '@/lib/format';
import { AnnouncementComposer } from './AnnouncementComposer';
import { clearNotifications, fetchNotifications, fetchUnreadCount, INBOX_KEYS, LIST_KEY, markAllRead, UNREAD_KEY } from './api';
import { groupByDay, TYPE_FILTER_OPTIONS, type DayGroup } from './notification-meta';
import { NotificationPreferences } from './NotificationPreferences';
import { NotificationRow } from './NotificationRow';
import { useNotificationActions } from './useNotificationActions';

const DEFAULTS = { status: 'all', type: '', page: '1' };
const PAGE_SIZE = 20;
const DAY_KANJI: Record<DayGroup, string> = { Today: '今日', Yesterday: '昨日', Earlier: '以前' };

type Tab = 'all' | 'unread';
type Confirm = 'read-all' | 'clear' | null;

export function NotificationsCenter() {
  const { can } = useAuth();
  const [state, update] = useQueryState(DEFAULTS);
  const tab: Tab = state.status === 'unread' ? 'unread' : 'all';
  const query = { status: tab, type: state.type, page: state.page, pageSize: PAGE_SIZE };
  const list = useApiQuery(`${LIST_KEY}:${JSON.stringify(query)}`, (signal) => fetchNotifications(query, signal));
  const unread = useApiQuery(UNREAD_KEY, fetchUnreadCount);
  const unreadCount = unread.data?.count ?? 0;
  const actions = useNotificationActions();
  const [confirm, setConfirm] = useState<Confirm>(null);

  const readAll = useApiMutation(markAllRead, {
    invalidate: INBOX_KEYS,
    successMessage: (r) => `Marked ${formatNumber(r.updated)} notification${r.updated === 1 ? '' : 's'} as read`,
    onSuccess: () => setConfirm(null),
  });
  const clearRead = useApiMutation(
    useCallback(() => clearNotifications('read'), []),
    {
      invalidate: INBOX_KEYS,
      successMessage: (r) => (r.deleted === 0 ? 'There were no read notifications to clear' : `Cleared ${formatNumber(r.deleted)} read notification${r.deleted === 1 ? '' : 's'}`),
      onSuccess: () => {
        setConfirm(null);
        update({ page: '1' }, false);
      },
    },
  );

  const items = list.data?.data;
  const filtered = Boolean(state.type);
  const page = Number(state.page) || 1;

  let inbox: ReactNode;
  if (list.error && !items) {
    inbox = <ErrorState error={list.error} onRetry={list.refetch} />;
  } else if (!items) {
    inbox = <LoadingState rows={5} label="Loading notifications" />;
  } else if (items.length === 0) {
    inbox =
      page > 1 ? (
        <EmptyState icon={<Inbox />} title="Nothing on this page" description="Notifications may have been cleared." action={<Button variant="secondary" onClick={() => update({ page: '1' }, false)}>Back to the first page</Button>} />
      ) : filtered ? (
        <EmptyState icon={<Filter />} title="Nothing of this kind yet" description="Try another type, or show everything." action={<Button variant="secondary" onClick={() => update({ type: '' })}>Show all types</Button>} />
      ) : tab === 'unread' ? (
        <EmptyState icon={<PartyPopper />} title="Inbox zero. Nicely done!" description="You've read everything. Time for a cup of matcha." action={<Button variant="secondary" onClick={() => update({ status: '' })}>See all notifications</Button>} />
      ) : (
        <EmptyState
          icon={<BellRing />}
          title="No notifications yet"
          description="When teammates assign you tasks, share documents or invite you to events, you'll hear about it here first."
        />
      );
  } else {
    inbox = (
      <div className="space-y-7">
        {groupByDay(items).map((group) => (
          <section key={group.label} aria-labelledby={`group-${group.label}`}>
            <h3 id={`group-${group.label}`} className="mb-2.5 flex items-center gap-3 px-1 text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">
              <span lang="ja" aria-hidden className="font-kanji text-sm tracking-normal text-gradient normal-case">
                {DAY_KANJI[group.label]}
              </span>
              <span>{group.label}</span>
              <span aria-hidden className="h-px flex-1 bg-linear-to-r from-line-strong to-transparent" />
              <span className="tabular font-medium tracking-normal">{group.items.length}</span>
            </h3>
            <ul className="stagger space-y-1.5">
              {group.items.map((item) => (
                <li key={item.id}>
                  <NotificationRow item={item} onOpen={actions.open} onToggle={actions.toggle} onDelete={actions.remove} disabled={actions.pending} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  const tabs = [
    { key: 'all' as const, label: 'All', icon: <Inbox />, content: inbox },
    { key: 'unread' as const, label: unreadCount > 0 ? `Unread (${unreadCount > 99 ? '99+' : unreadCount})` : 'Unread', icon: <BellDot />, content: inbox },
  ];

  return (
    <PageContainer>
      <PageHeader
        kanji="通知"
        kanjiMeaning="Notifications"
        eyebrow="Inbox"
        title={
          <>
            Notifications
            {unreadCount > 0 && (
              <span className="ml-3 inline-flex h-8 animate-pop items-center rounded-full bg-accent-gradient px-3 align-middle font-sans text-sm font-bold text-white tabular shadow-glow">
                <CountUp value={formatNumber(unreadCount)} /> new
              </span>
            )}
          </>
        }
        description="Assignments, invitations, shares and announcements, all in one place."
        actions={
          <>
            <Button variant="secondary" icon={<CheckCheck className="size-4" />} disabled={unreadCount === 0} onClick={() => setConfirm('read-all')}>
              Mark all read
            </Button>
            <Button variant="ghost" icon={<Eraser className="size-4" />} onClick={() => setConfirm('clear')}>
              Clear read
            </Button>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
        <section aria-label="Inbox" className="glow-frame relative rounded-xl border border-line bg-surface p-4 shadow-card sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-ink-3" aria-live="polite">
              {list.data ? (
                <>
                  <span className="font-semibold text-ink-2 tabular">{formatNumber(list.data.meta.total)}</span> {tab === 'unread' ? 'unread' : 'in total'}
                  {filtered && ' of this type'}
                </>
              ) : (
                ' '
              )}
            </p>
            <div className="w-full sm:w-56">
              <Select aria-label="Filter by type" value={state.type} onChange={(e) => update({ type: e.target.value })} placeholder="All types" options={TYPE_FILTER_OPTIONS} />
            </div>
          </div>
          <Tabs<Tab> label="Notification status" items={tabs} value={tab} onChange={(next) => update({ status: next === 'all' ? '' : next })} />
          {list.data && list.data.meta.totalPages > 1 && (
            <div className="mt-6 border-t border-line pt-4">
              <Pagination meta={list.data.meta} onPageChange={(p) => update({ page: String(p) }, false)} label="notifications" />
            </div>
          )}
        </section>

        <aside className="space-y-6" aria-label="Notification settings">
          <NotificationPreferences />
          {can('notifications.broadcast') && <AnnouncementComposer />}
        </aside>
      </div>

      <ConfirmationDialog
        open={confirm === 'read-all'}
        title="Mark everything as read?"
        description={`${formatNumber(unreadCount)} unread notification${unreadCount === 1 ? '' : 's'} will be marked as read.`}
        confirmLabel="Mark all read"
        pending={readAll.isPending}
        onConfirm={() => void readAll.run().catch(() => undefined)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmationDialog
        open={confirm === 'clear'}
        title="Clear read notifications?"
        description="Every notification you've already read will be deleted. Unread ones stay put. This can't be undone."
        confirmLabel="Clear read"
        tone="danger"
        pending={clearRead.isPending}
        onConfirm={() => void clearRead.run().catch(() => undefined)}
        onCancel={() => setConfirm(null)}
      />
    </PageContainer>
  );
}
