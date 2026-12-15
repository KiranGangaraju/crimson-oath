'use client';

import { CalendarDays, CalendarPlus, CalendarRange, ChevronLeft, ChevronRight, Hourglass, ListTodo, Sparkles } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { CalendarEventItem } from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { StatCard } from '@/components/data-display/StatCard';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/components/feedback/Toast';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { invalidateQueries, useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { AgendaView, AGENDA_DAYS } from './AgendaView';
import { EVENTS_KEY, eventsKey, fetchEvents, fetchUpcoming, rescheduleEvent, upcomingKey } from './api';
import {
  addMonths,
  dayToKey,
  dayToLocalDate,
  describeEventTime,
  formatDayShort,
  formatMonth,
  isDayKey,
  keyToDay,
  localDay,
  monthGrid,
  shiftByDays,
  weekStart,
} from './dates';
import { EventDialog, type EventDialogState } from './EventDialog';
import { EventDrawer } from './EventDrawer';
import { MonthView } from './MonthView';
import { TONES } from './tones';
import { useNow } from './useNow';
import { WeekView, type Reschedule } from './WeekView';

const VIEWS = [
  { key: 'month', label: 'Month', icon: CalendarDays },
  { key: 'week', label: 'Week', icon: CalendarRange },
  { key: 'agenda', label: 'Agenda', icon: ListTodo },
] as const;
type View = (typeof VIEWS)[number]['key'];

const DEFAULTS = { view: 'month', date: '', event: '' };

interface Override {
  /** updatedAt of the record that was dragged; once the server copy changes, the override is obsolete. */
  base: string;
  patch: Reschedule;
}

function rangeFor(view: View, cursor: number): { start: number; days: number } {
  if (view === 'month') return { start: monthGrid(cursor).first, days: 42 };
  if (view === 'week') return { start: weekStart(cursor), days: 7 };
  return { start: cursor, days: AGENDA_DAYS };
}

function titleFor(view: View, cursor: number, start: number): string {
  if (view === 'month') return formatMonth(cursor);
  if (view === 'week') return `${formatDayShort(start)} – ${formatDayShort(start + 6)}`;
  return `From ${formatDayShort(start)}`;
}

function NextUp({ onOpen }: { onOpen: (e: CalendarEventItem) => void }) {
  const upcoming = useApiQuery(upcomingKey(1), (signal) => fetchUpcoming(1, signal));
  const next = upcoming.data?.[0];
  return (
    <section className="glow-frame relative overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card">
      <div aria-hidden className="speed-lines absolute inset-0 opacity-50" />
      <div className="relative flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-ink-2">Next up</h3>
        <span className="flex size-9 items-center justify-center rounded-xl bg-accent-gradient text-white shadow-glow">
          <Sparkles className="size-4" aria-hidden />
        </span>
      </div>
      {upcoming.isLoading ? (
        <Skeleton className="mt-3 h-9 w-40" />
      ) : next ? (
        <button type="button" onClick={() => onOpen(next)} className="relative mt-2 block w-full text-left">
          <span className="flex items-center gap-2">
            <span aria-hidden className={cn('size-2.5 shrink-0 rotate-45', TONES[next.color].dot)} />
            <span className="truncate font-display text-xl font-black tracking-tight text-ink hover:text-accent-text">{next.title}</span>
          </span>
          <span className="mt-1 block truncate text-[13px] text-ink-3">{describeEventTime(next)}</span>
        </button>
      ) : (
        <p className="relative mt-3 text-[13px] text-ink-3">No battles scheduled.</p>
      )}
    </section>
  );
}

export function CalendarView() {
  const toast = useToast();
  const [state, update] = useQueryState(DEFAULTS);
  const now = useNow();
  const today = localDay(new Date(now));
  const view: View = VIEWS.some((v) => v.key === state.view) ? (state.view as View) : 'month';
  const cursor = isDayKey(state.date) ? keyToDay(state.date) : today;
  const range = rangeFor(view, cursor);
  const from = dayToLocalDate(range.start).toISOString();
  const to = dayToLocalDate(range.start + range.days).toISOString();
  const query = useApiQuery(eventsKey(from, to), (signal) => fetchEvents(from, to, signal));

  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [dialog, setDialog] = useState<EventDialogState | null>(null);

  const events = (query.data ?? []).map((e) => {
    const o = overrides[e.id];
    return o && o.base === e.updatedAt ? { ...e, ...o.patch } : e;
  });
  const pending = events.filter((e) => e.myResponse === 'PENDING').length;

  const setCursor = (day: number) => update({ date: day === today ? '' : dayToKey(day) }, false);
  const setView = (next: View) => update({ view: next }, false);
  const open = useCallback((e: CalendarEventItem) => update({ event: e.id }, false), [update]);
  const closeDrawer = useCallback(() => update({ event: '' }, false), [update]);
  const closeDialog = useCallback(() => setDialog(null), []);

  const step = (direction: -1 | 1) => {
    if (view === 'month') setCursor(addMonths(cursor, direction));
    else setCursor(cursor + direction * 7);
  };

  /** Optimistic reschedule: show the new slot at once, roll back if the server refuses. */
  const reschedule = async (event: CalendarEventItem, next: Reschedule) => {
    setOverrides((o) => ({ ...o, [event.id]: { base: event.updatedAt, patch: next } }));
    try {
      const saved = await rescheduleEvent(event.id, next);
      invalidateQueries(EVENTS_KEY, 'dashboard');
      toast.success(`“${saved.title}” moved to ${describeEventTime(saved)}`);
    } catch (error) {
      setOverrides((o) => {
        const rest = { ...o };
        delete rest[event.id];
        return rest;
      });
      toast.error(errorMessage(error));
    }
  };

  const moveByDays = (event: CalendarEventItem, days: number) => void reschedule(event, { ...shiftByDays(event, days), allDay: event.allDay });
  const createOn = (day: number, options: { hour?: number; allDay?: boolean } = {}) => setDialog({ kind: 'create', day, ...options });
  const edit = (event: CalendarEventItem) => {
    closeDrawer();
    setDialog({ kind: 'edit', event });
  };

  return (
    <PageContainer>
      <PageHeader
        kanji="暦"
        kanjiMeaning="Calendar"
        eyebrow="Schedule"
        title="Calendar"
        description="Every meeting, milestone and deadline your squad has sworn to — laid out on one battlefield."
        actions={
          <Button icon={<CalendarPlus className="size-4" />} onClick={() => createOn(cursor)}>
            New event
          </Button>
        }
      />

      <div className="stagger mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label={view === 'agenda' ? `Next ${AGENDA_DAYS} days` : `In this ${view}`} value={events.length} hint={events.length === 1 ? 'event' : 'events'} icon={<CalendarDays />} loading={query.isLoading} />
        <StatCard label="Awaiting your reply" value={pending} hint={pending ? 'Open an event to respond' : 'No replies owed'} icon={<Hourglass />} loading={query.isLoading} />
        <NextUp onOpen={open} />
      </div>

      <section aria-label="Calendar" className="glow-frame rounded-xl border border-line bg-surface p-3 shadow-card sm:p-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <IconButton label={`Previous ${view === 'month' ? 'month' : 'week'}`} icon={<ChevronLeft className="size-4" />} size="sm" onClick={() => step(-1)} />
            <IconButton label={`Next ${view === 'month' ? 'month' : 'week'}`} icon={<ChevronRight className="size-4" />} size="sm" onClick={() => step(1)} />
          </div>
          <Button variant="secondary" size="sm" onClick={() => setCursor(today)} disabled={cursor === today}>
            Today
          </Button>
          <h2 className="slash-underline min-w-0 flex-1 truncate pb-1 font-display text-xl font-black tracking-wide uppercase sm:text-2xl" aria-live="polite">
            {titleFor(view, cursor, range.start)}
            {query.isFetching && !query.isLoading && <span className="sr-only"> (updating)</span>}
          </h2>
          <div role="group" aria-label="Calendar view" className="flex gap-1 border border-line bg-sunken p-1">
            {VIEWS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => setView(key)}
                className={cn(
                  'blade-sm flex items-center gap-1.5 px-3 py-1.5 font-display text-[13px] font-bold tracking-wider uppercase transition-all duration-300',
                  view === key ? 'bg-accent-gradient text-white shadow-glow' : 'text-ink-2 hover:text-ink',
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </div>

        {query.error && !query.data ? (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ) : query.isLoading ? (
          <Skeleton className="h-[42rem] w-full rounded-xl" />
        ) : (
          <div key={view} className={cn('animate-rise transition-opacity duration-300', query.isFetching && 'opacity-80')}>
            {view === 'month' && <MonthView cursor={cursor} today={today} events={events} onOpen={open} onCreate={createOn} onCursor={setCursor} onMove={moveByDays} />}
            {view === 'week' && <WeekView start={range.start} today={today} now={now} events={events} onOpen={open} onCreate={createOn} onReschedule={(e, next) => void reschedule(e, next)} />}
            {view === 'agenda' && <AgendaView from={range.start} today={today} events={events} onOpen={open} onCreate={createOn} />}
          </div>
        )}
        {view !== 'agenda' && (
          <p className="mt-3 text-xs text-ink-3">
            Tip: drag an event to reschedule it, or open it and edit the dates. Dashed events are waiting for your reply.
          </p>
        )}
      </section>

      <EventDrawer id={state.event || null} preview={events.find((e) => e.id === state.event)} onClose={closeDrawer} onEdit={edit} />
      <EventDialog state={dialog} onClose={closeDialog} />
    </PageContainer>
  );
}
