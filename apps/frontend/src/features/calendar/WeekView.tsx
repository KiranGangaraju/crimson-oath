'use client';

import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { CalendarEventItem } from '@vellum/shared';
import { cn } from '@/lib/cn';
import { DAY_MS, dayToLocalDate, eventDays, formatDayLong, formatHour, layoutDay, layoutRow, WEEKDAYS } from './dates';
import { DRAG_TYPE, EventBlock, EventChip } from './EventChip';

const HOUR_PX = 48;
const LANE_PX = 24;
const MAX_ALL_DAY_LANES = 3;
const SNAP_MIN = 15;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

export interface Reschedule {
  startsAt: string;
  endsAt: string;
  allDay: boolean;
}

export interface WeekViewProps {
  start: number;
  today: number;
  now: number;
  events: CalendarEventItem[];
  onOpen: (event: CalendarEventItem) => void;
  onCreate: (day: number, options: { hour?: number; allDay?: boolean }) => void;
  onReschedule: (event: CalendarEventItem, next: Reschedule) => void;
}

/** Scrolls the time grid to 08:00 once, when it first mounts. Module-level so the ref callback is stable. */
function scrollToMorning(el: HTMLDivElement | null) {
  if (el) el.scrollTop = 8 * HOUR_PX - 12;
}

const at = (day: number, minutes: number) => {
  const d = dayToLocalDate(day);
  d.setHours(0, minutes, 0, 0);
  return d;
};

/** Seven-day time grid (00–24) with an all-day lane, positioned events and a live "now" line. */
export function WeekView({ start, today, now, events, onOpen, onCreate, onReschedule }: WeekViewProps) {
  const days = Array.from({ length: 7 }, (_, i) => start + i);
  const rootRef = useRef<HTMLDivElement>(null);
  const grabOffset = useRef(0);
  const [dragging, setDragging] = useState<CalendarEventItem | null>(null);
  const [slot, setSlot] = useState<{ day: number; hour: number } | null>(null);
  const activeSlot = slot && slot.day >= start && slot.day < start + 7 ? slot : { day: today >= start && today < start + 7 ? today : start, hour: 8 };

  const allDayEvents = events.filter((e) => e.allDay || eventDays(e).last > eventDays(e).first);
  const { segments, hidden } = layoutRow(allDayEvents, start, MAX_ALL_DAY_LANES);
  const lanes = Math.max(1, ...segments.map((s) => s.lane + 1));
  const nowMinutes = (now - dayToLocalDate(today).getTime()) / 60_000;
  const todayCol = today - start;

  const endDrag = () => setDragging(null);
  const startDrag = (event: CalendarEventItem, e: DragEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    grabOffset.current = event.allDay ? 0 : ((e.clientY - rect.top) / HOUR_PX) * 60;
    setDragging(event);
  };

  const allowDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!dragging || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const dropOnTime = (day: number, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const event = dragging;
    endDrag();
    if (!event) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = ((e.clientY - rect.top) / HOUR_PX) * 60 - grabOffset.current;
    const minutes = Math.min(1440 - SNAP_MIN, Math.max(0, Math.round(raw / SNAP_MIN) * SNAP_MIN));
    const duration = event.allDay ? 60 * 60_000 : Date.parse(event.endsAt) - Date.parse(event.startsAt);
    const startsAt = at(day, minutes);
    if (!event.allDay && startsAt.getTime() === Date.parse(event.startsAt)) return;
    onReschedule(event, { startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + duration).toISOString(), allDay: false });
  };

  const dropOnAllDay = (day: number, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const event = dragging;
    endDrag();
    if (!event) return;
    if (event.allDay) {
      const { first, last } = eventDays(event);
      if (first === day) return;
      onReschedule(event, { startsAt: new Date(day * DAY_MS).toISOString(), endsAt: new Date((day + last - first + 1) * DAY_MS).toISOString(), allDay: true });
    } else {
      onReschedule(event, { startsAt: new Date(day * DAY_MS).toISOString(), endsAt: new Date((day + 1) * DAY_MS).toISOString(), allDay: true });
    }
  };

  const onSlotKey = (e: KeyboardEvent<HTMLButtonElement>, day: number, hour: number) => {
    const moves: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const next = { day: Math.min(start + 6, Math.max(start, day + move[0])), hour: Math.min(23, Math.max(0, hour + move[1])) };
    setSlot(next);
    rootRef.current?.querySelector<HTMLButtonElement>(`[data-slot="${next.day}-${next.hour}"]`)?.focus();
  };

  return (
    <div ref={rootRef} className="overflow-hidden rounded-xl border border-line">
      {/* Day headers */}
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-line bg-surface-2">
        <div />
        {days.map((day, i) => {
          const isToday = day === today;
          return (
            <div key={day} className="flex flex-col items-center gap-0.5 border-l border-line py-2">
              <span className={cn('text-[11px] font-semibold tracking-[0.14em] uppercase', i >= 5 ? 'text-accent-text' : 'text-ink-3')}>{WEEKDAYS[i]}</span>
              <span
                className={cn(
                  'flex size-8 items-center justify-center font-display text-base font-bold tabular',
                  isToday ? 'blade-sm bg-accent-gradient text-white' : 'text-ink',
                )}
              >
                {new Date(day * DAY_MS).getUTCDate()}
              </span>
              {isToday && <span className="sr-only">Today</span>}
            </div>
          );
        })}
      </div>

      {/* All-day lane */}
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] border-b border-line bg-surface">
        <div className="flex items-start justify-end px-2 pt-2 text-[10px] font-semibold tracking-wider text-ink-3 uppercase">All day</div>
        {days.map((day, col) => (
          <div
            key={day}
            onDragOver={allowDrop}
            onDrop={(e) => dropOnAllDay(day, e)}
            className={cn('relative border-l border-line', day === today && 'bg-accent-soft')}
            style={{ height: lanes * LANE_PX + 14 + (hidden[col]! > 0 ? 16 : 0) }}
          >
            <button
              type="button"
              onClick={() => onCreate(day, { allDay: true })}
              aria-label={`Add an all-day event on ${formatDayLong(day)}`}
              className="absolute inset-0 z-0 focus-visible:outline-offset-[-3px]"
            />
            {segments
              .filter((s) => s.col === col)
              .map((s) => (
                <EventChip
                  key={s.event.id}
                  event={s.event}
                  onOpen={onOpen}
                  onDragStart={startDrag}
                  onDragEnd={endDrag}
                  dragging={dragging?.id === s.event.id}
                  continuesBefore={s.continuesBefore}
                  continuesAfter={s.continuesAfter}
                  className={cn('absolute z-10', dragging && 'pointer-events-none')}
                  style={{
                    top: 6 + s.lane * LANE_PX,
                    left: s.continuesBefore ? 0 : 3,
                    width: `calc(${s.span * 100}% + ${s.span - 1}px - ${(s.continuesBefore ? 0 : 3) + (s.continuesAfter ? 0 : 3)}px)`,
                  }}
                />
              ))}
            {hidden[col]! > 0 && <span className="absolute bottom-1 left-2 z-10 text-[10px] font-semibold text-ink-3">+{hidden[col]} more</span>}
          </div>
        ))}
      </div>

      {/* Time grid */}
      <div ref={scrollToMorning} className="relative max-h-[38rem] overflow-y-auto bg-surface" aria-label="Time grid" role="group">
        <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]" style={{ height: 24 * HOUR_PX }}>
          <div className="relative" aria-hidden>
            {HOURS.slice(1).map((h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 text-[10px] font-medium text-ink-3 tabular" style={{ top: h * HOUR_PX }}>
                {formatHour(h)}
              </span>
            ))}
          </div>
          {days.map((day, col) => {
            const blocks = layoutDay(
              events.filter((e) => {
                if (e.allDay) return false;
                const { first, last } = eventDays(e);
                return first <= day && last >= day && first === last;
              }),
              day,
            );
            return (
              <div
                key={day}
                onDragOver={allowDrop}
                onDrop={(e) => dropOnTime(day, e)}
                className={cn(
                  'relative border-l border-line bg-[repeating-linear-gradient(to_bottom,var(--line)_0,var(--line)_1px,transparent_1px,transparent_48px)]',
                  day === today && 'bg-accent-soft',
                  col >= 5 && day !== today && 'bg-surface-2',
                )}
              >
                {HOURS.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    data-slot={`${day}-${hour}`}
                    tabIndex={activeSlot.day === day && activeSlot.hour === hour ? 0 : -1}
                    onClick={() => onCreate(day, { hour })}
                    onFocus={() => setSlot({ day, hour })}
                    onKeyDown={(e) => onSlotKey(e, day, hour)}
                    aria-label={`Add event on ${formatDayLong(day)} at ${formatHour(hour)}`}
                    className="absolute inset-x-0 z-0 transition-colors hover:bg-accent-soft/60 focus-visible:outline-offset-[-3px]"
                    style={{ top: hour * HOUR_PX, height: HOUR_PX }}
                  />
                ))}
                {blocks.map((b) => (
                  <EventBlock
                    key={b.event.id}
                    event={b.event}
                    onOpen={onOpen}
                    onDragStart={startDrag}
                    onDragEnd={endDrag}
                    dragging={dragging?.id === b.event.id}
                    compact={b.height < 44}
                    style={{
                      top: (b.top / 60) * HOUR_PX + 1,
                      height: (b.height / 60) * HOUR_PX - 2,
                      left: `calc(${(b.column / b.columns) * 100}% + 2px)`,
                      width: `calc(${100 / b.columns}% - 4px)`,
                      pointerEvents: dragging ? 'none' : undefined,
                    }}
                  />
                ))}
                {col === todayCol && nowMinutes >= 0 && nowMinutes < 1440 && (
                  <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: (nowMinutes / 60) * HOUR_PX }}>
                    <span className="-ml-1.5 size-3 rotate-45 bg-accent shadow-glow" />
                    <span className="h-0.5 flex-1 bg-accent-gradient shadow-glow" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
