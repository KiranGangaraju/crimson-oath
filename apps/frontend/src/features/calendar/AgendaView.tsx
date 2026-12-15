'use client';

import { CalendarPlus, Lock, MapPin } from 'lucide-react';
import type { CalendarEventItem } from '@vellum/shared';
import { EmptyState } from '@/components/data-display/EmptyState';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { DAY_MS, dayToLocalDate, eventDays, formatTime } from './dates';
import { RsvpBadge } from './EventDrawer';
import { TONES } from './tones';

export const AGENDA_DAYS = 30;

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const monthDay = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric' });

function timeLabel(event: CalendarEventItem, day: number): string {
  if (event.allDay) return 'All day';
  const { first, last } = eventDays(event);
  if (first === last) return `${formatTime(event.startsAt)} – ${formatTime(event.endsAt)}`;
  if (day === first) return `From ${formatTime(event.startsAt)}`;
  if (day === last) return `Until ${formatTime(event.endsAt)}`;
  return 'All day';
}

/** Upcoming events grouped by day, from the cursor date forward. Multi-day events appear on each of their days. */
export function AgendaView({ from, today, events, onOpen, onCreate }: { from: number; today: number; events: CalendarEventItem[]; onOpen: (e: CalendarEventItem) => void; onCreate: (day: number) => void }) {
  const groups = Array.from({ length: AGENDA_DAYS }, (_, i) => from + i)
    .map((day) => ({
      day,
      items: events.filter((e) => {
        const { first, last } = eventDays(e);
        return first <= day && last >= day;
      }),
    }))
    .filter((g) => g.items.length > 0);

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={<CalendarPlus />}
        title="No battles ahead"
        description={`Nothing scheduled in the next ${AGENDA_DAYS} days. Rally your team and plan the next one.`}
        action={<Button icon={<CalendarPlus className="size-4" />} onClick={() => onCreate(from)}>New event</Button>}
      />
    );
  }

  return (
    <ol className="stagger space-y-6" aria-label="Agenda">
      {groups.map(({ day, items }) => {
        const date = dayToLocalDate(day);
        const isToday = day === today;
        const relative = isToday ? 'Today' : day === today + 1 ? 'Tomorrow' : null;
        return (
          <li key={day} className="grid gap-3 sm:grid-cols-[9rem_1fr]">
            <h3 className="flex items-baseline gap-3 sm:sticky sm:top-20 sm:flex-col sm:items-start sm:gap-0 sm:self-start">
              <span className={cn('font-display text-4xl leading-none font-black tabular', isToday ? 'text-gradient' : 'text-ink')}>{new Date(day * DAY_MS).getUTCDate()}</span>
              <span className="text-sm font-semibold text-ink">{relative ?? weekday.format(date)}</span>
              <span className="text-xs text-ink-3">{monthDay.format(date)}</span>
            </h3>
            <ul className="space-y-2">
              {items.map((event) => {
                const tone = TONES[event.color];
                return (
                  <li key={event.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(event)}
                      className={cn(
                        'glow-frame group relative flex w-full items-center gap-4 overflow-hidden rounded-xl border border-line bg-surface py-3 pr-4 pl-5 text-left shadow-card transition-[transform,box-shadow] duration-300',
                        'hover:-translate-y-0.5 hover:shadow-pop',
                        event.myResponse === 'DECLINED' && 'opacity-60',
                      )}
                    >
                      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', tone.bar)} />
                      <span aria-hidden className={cn('absolute -top-8 -right-8 size-24 rounded-full opacity-20 blur-2xl transition-transform duration-500 group-hover:scale-150', tone.dot)} />
                      <span className="w-28 shrink-0 text-[13px] font-semibold text-ink-2 tabular">{timeLabel(event, day)}</span>
                      <span className="relative min-w-0 flex-1">
                        <span className={cn('flex items-center gap-1.5 truncate font-semibold text-ink', event.myResponse === 'DECLINED' && 'line-through')}>
                          {event.title}
                          {event.visibility === 'PRIVATE' && <Lock className="size-3.5 shrink-0 text-ink-3" aria-label="Private" />}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                          {event.location && (
                            <span className="flex min-w-0 items-center gap-1">
                              <MapPin className="size-3 shrink-0" aria-hidden />
                              <span className="truncate">{event.location}</span>
                            </span>
                          )}
                          {event.project && <span>{event.project.key} · {event.project.name}</span>}
                          <span>{event.isOrganizer ? 'You organise' : `By ${event.organizer.fullName}`}</span>
                        </span>
                      </span>
                      <span className="relative hidden -space-x-2 md:flex" aria-hidden>
                        {[event.organizer, ...event.attendees.map((a) => a.user)].slice(0, 4).map((u) => (
                          <Avatar key={u.id} name={u.fullName} src={u.avatarUrl} size="xs" />
                        ))}
                        {event.attendees.length > 3 && <span className="flex size-6 items-center justify-center rounded-sm bg-sunken text-[10px] font-semibold text-ink-2 ring-2 ring-surface-solid">+{event.attendees.length - 3}</span>}
                      </span>
                      <span className="relative shrink-0">{event.myResponse ? <RsvpBadge status={event.myResponse} /> : event.isOrganizer ? <Badge tone="accent">Organiser</Badge> : null}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
