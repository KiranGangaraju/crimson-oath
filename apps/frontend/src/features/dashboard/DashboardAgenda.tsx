'use client';

import { CalendarDays, ListTodo } from 'lucide-react';
import Link from 'next/link';
import type { CalendarEventItem, MyTask } from '@vellum/shared';
import { EmptyState } from '@/components/data-display/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { fetchUpcoming, upcomingKey } from '@/features/calendar/api';
import { TONES } from '@/features/calendar/tones';
import { DueBadge, PriorityIcon } from '@/features/projects/visuals';
import { useApiQuery } from '@/hooks/useApiQuery';
import { api } from '@/lib/api/client';

const TASK_LIMIT = 6;
const EVENT_LIMIT = 5;

const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const allDayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

function eventWhen(e: CalendarEventItem): string {
  if (e.allDay) return `${allDayFmt.format(new Date(e.startsAt))} · All day`;
  const start = new Date(e.startsAt);
  return `${dayFmt.format(start)} · ${timeFmt.format(start)}–${timeFmt.format(new Date(e.endsAt))}`;
}

function Panel({ id, title, href, linkLabel, children }: { id: string; title: string; href: string; linkLabel: string; children: React.ReactNode }) {
  return (
    <section className="glow-frame rounded-xl border border-line bg-surface shadow-card" aria-labelledby={id}>
      <header className="flex items-center justify-between px-5 pt-5 pb-2">
        <h2 id={id} className="font-display text-lg font-bold uppercase">{title}</h2>
        <Link href={href} className="rounded-sm text-[13px] text-accent-text hover:underline">{linkLabel}</Link>
      </header>
      {children}
    </section>
  );
}

function RowsSkeleton() {
  return (
    <div className="space-y-2 px-5 pb-5">
      {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}
    </div>
  );
}

export function MyTasksPanel() {
  const { data, isLoading, error } = useApiQuery(`tasks:mine:${TASK_LIMIT}`, (signal) =>
    api.get<MyTask[]>('/tasks/mine', { query: { limit: TASK_LIMIT }, signal }),
  );
  return (
    <Panel id="my-tasks" title="Your orders" href="/projects" linkLabel="All projects">
      {isLoading ? (
        <RowsSkeleton />
      ) : error ? (
        <p className="px-5 pb-5 text-sm text-ink-3">Tasks could not be loaded.</p>
      ) : data?.length ? (
        <ul className="divide-y divide-line px-1 pb-1">
          {data.map((t) => (
            <li key={t.id}>
              <Link href={`/projects/${t.project.id}?task=${t.id}`} className="flex items-center gap-3 rounded-sm px-4 py-3 hover:bg-surface-2">
                <PriorityIcon priority={t.priority} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{t.title}</span>
                  <span className="block truncate text-xs text-ink-3">
                    <span className="font-mono">{t.key}</span> · {t.project.name}
                  </span>
                </span>
                <DueBadge dueDate={t.dueDate} status={t.status} compact />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<ListTodo />} title="No open tasks" description="Tasks assigned to you will appear here." />
      )}
    </Panel>
  );
}

export function UpcomingEventsPanel() {
  const { data, isLoading, error } = useApiQuery(upcomingKey(EVENT_LIMIT), (signal) => fetchUpcoming(EVENT_LIMIT, signal));
  return (
    <Panel id="upcoming-events" title="Upcoming battles" href="/calendar" linkLabel="Open calendar">
      {isLoading ? (
        <RowsSkeleton />
      ) : error ? (
        <p className="px-5 pb-5 text-sm text-ink-3">Events could not be loaded.</p>
      ) : data?.length ? (
        <ul className="divide-y divide-line px-1 pb-1">
          {data.map((e) => (
            <li key={e.id}>
              <Link href={`/calendar?event=${e.id}`} className="flex items-center gap-3 rounded-sm px-4 py-3 hover:bg-surface-2">
                <span className={`h-9 w-1 shrink-0 ${TONES[e.color].bar}`} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{e.title}</span>
                  <span className="block truncate text-xs text-ink-3 tabular">
                    {eventWhen(e)}
                    {e.location ? ` · ${e.location}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<CalendarDays />} title="Nothing scheduled" description="Events you organise or attend will appear here." />
      )}
    </Panel>
  );
}
