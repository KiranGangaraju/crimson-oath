'use client';

import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { CalendarEventItem } from '@vellum/shared';
import { Popover } from '@/components/ui/Popover';
import { cn } from '@/lib/cn';
import { addMonths, eventDays, formatDayLong, formatMonth, layoutRow, monthGrid, monthOf, WEEKDAYS } from './dates';
import { DRAG_TYPE, EventChip } from './EventChip';

const MAX_LANES = 3;
const LANE_PX = 24;
const HEADER_PX = 30;

export interface MonthViewProps {
  cursor: number;
  today: number;
  events: CalendarEventItem[];
  onOpen: (event: CalendarEventItem) => void;
  onCreate: (day: number) => void;
  onCursor: (day: number) => void;
  onMove: (event: CalendarEventItem, days: number) => void;
}

const KEY_STEPS: Record<string, (day: number) => number> = {
  ArrowLeft: (d) => d - 1,
  ArrowRight: (d) => d + 1,
  ArrowUp: (d) => d - 7,
  ArrowDown: (d) => d + 7,
  Home: (d) => d - ((new Date(d * 86_400_000).getUTCDay() + 6) % 7),
  End: (d) => d + (6 - ((new Date(d * 86_400_000).getUTCDay() + 6) % 7)),
  PageUp: (d) => addMonths(d, -1),
  PageDown: (d) => addMonths(d, 1),
};

/**
 * Six Monday-first weeks. Each day is a grid cell whose background button creates an event; chips sit above it,
 * spanning multi-day events across the row. Arrow keys move between days (roving tab stop); chips are reachable
 * with Tab and open the event, whose dialog is the keyboard alternative to dragging.
 */
export function MonthView({ cursor, today, events, onOpen, onCreate, onCursor, onMove }: MonthViewProps) {
  const { days, month } = monthGrid(cursor);
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  const gridRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<CalendarEventItem | null>(null);
  const [dropDay, setDropDay] = useState<number | null>(null);

  // Keep keyboard focus on the cursor day when it moves to another month (the cells are re-rendered).
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid?.contains(document.activeElement) || document.activeElement?.closest('[data-event-chip]')) return;
    grid.querySelector<HTMLButtonElement>(`[data-day="${cursor}"]`)?.focus();
  }, [cursor]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, day: number) => {
    const step = KEY_STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const next = step(day);
    onCursor(next);
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus();
  };

  const endDrag = () => {
    setDragging(null);
    setDropDay(null);
  };

  const dropHandlers = (day: number) => ({
    onDragOver: (e: DragEvent<HTMLDivElement>) => {
      if (!dragging || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dropDay !== day) setDropDay(day);
    },
    onDrop: (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (dragging) {
        const delta = day - eventDays(dragging).first;
        if (delta !== 0) onMove(dragging, delta);
      }
      endDrag();
    },
  });

  return (
    <div ref={gridRef} role="grid" aria-label={formatMonth(cursor)} aria-describedby="month-help" className="rounded-xl border border-line">
      <p id="month-help" className="sr-only">
        Use the arrow keys to move between days, Page Up and Page Down to change month, and Enter to add an event. Tab reaches the events of the day.
      </p>
      <div role="row" className="grid grid-cols-7 rounded-t-xl border-b border-line bg-surface-2">
        {WEEKDAYS.map((d, i) => (
          <div key={d} role="columnheader" className={cn('px-2 py-2 text-center text-[11px] font-semibold tracking-[0.14em] uppercase', i >= 5 ? 'text-accent-text' : 'text-ink-3')}>
            {d}
          </div>
        ))}
      </div>
      {weeks.map((week, w) => {
        const { segments, hidden } = layoutRow(events, week[0]!, MAX_LANES);
        return (
          <div key={week[0]} role="row" className="grid grid-cols-7 border-b border-line last:border-b-0">
            {week.map((day, col) => {
              const isToday = day === today;
              const inMonth = monthOf(day) === month;
              const label = `${formatDayLong(day)}${isToday ? ', today' : ''}`;
              const daySegments = segments.filter((s) => s.col === col);
              const dayEvents = events.filter((e) => {
                const { first, last } = eventDays(e);
                return first <= day && last >= day;
              });
              return (
                <div
                  key={day}
                  role="gridcell"
                  aria-selected={day === cursor}
                  {...dropHandlers(day)}
                  className={cn(
                    'relative min-h-[8.25rem] border-r border-line transition-colors duration-200 last:border-r-0',
                    isToday && 'shadow-glow ring-2 ring-accent ring-inset',
                    w === 5 && col === 0 && 'rounded-bl-xl',
                    w === 5 && col === 6 && 'rounded-br-xl',
                    inMonth ? 'bg-surface' : 'bg-sunken/60',
                    col >= 5 && inMonth && 'bg-surface-2',
                    isToday && 'bg-accent-soft',
                    dropDay === day && 'bg-accent-soft ring-2 ring-accent ring-inset',
                  )}
                >
                  <button
                    type="button"
                    data-day={day}
                    tabIndex={day === cursor ? 0 : -1}
                    onClick={() => onCreate(day)}
                    onKeyDown={(e) => onKeyDown(e, day)}
                    aria-label={`${label}. ${dayEvents.length === 0 ? 'No events' : `${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`}. Add event`}
                    className="group/day absolute inset-0 z-0 flex items-start justify-end p-1.5 text-left focus-visible:outline-offset-[-3px]"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'flex size-7 items-center justify-center font-display text-[13px] font-bold tabular transition-all duration-200',
                        isToday
                          ? 'blade-sm bg-accent-gradient text-white'
                          : inMonth
                            ? 'text-ink group-hover/day:bg-sunken'
                            : 'text-ink-3',
                      )}
                    >
                      {new Date(day * 86_400_000).getUTCDate()}
                    </span>
                    <span aria-hidden className="absolute bottom-1.5 left-2 text-[11px] font-medium text-accent-text opacity-0 transition-opacity duration-200 group-hover/day:opacity-100 group-focus-visible/day:opacity-100">
                      + Add
                    </span>
                  </button>
                  {daySegments.map((s) => (
                    <EventChip
                      key={s.event.id}
                      event={s.event}
                      onOpen={onOpen}
                      onDragStart={(ev) => setDragging(ev)}
                      onDragEnd={endDrag}
                      dragging={dragging?.id === s.event.id}
                      continuesBefore={s.continuesBefore}
                      continuesAfter={s.continuesAfter}
                      className={cn('absolute z-10', dragging && 'pointer-events-none')}
                      style={{
                        top: HEADER_PX + s.lane * LANE_PX + 6,
                        left: s.continuesBefore ? 0 : 4,
                        width: `calc(${s.span * 100}% + ${s.span - 1}px - ${(s.continuesBefore ? 0 : 4) + (s.continuesAfter ? 0 : 4)}px)`,
                      }}
                    />
                  ))}
                  {hidden[col]! > 0 && (
                    <div className="absolute bottom-1 left-1 z-10">
                      <Popover
                        triggerLabel={`Show all ${dayEvents.length} events on ${formatDayLong(day)}`}
                        trigger={<span>+{hidden[col]} more</span>}
                        triggerClassName="rounded-sm px-2 py-0.5 text-[11px] font-semibold text-accent-text hover:bg-accent-soft"
                        label={formatDayLong(day)}
                        className="w-64 p-2"
                      >
                        <p className="px-1 pb-2 text-xs font-semibold text-ink-2">{formatDayLong(day)}</p>
                        <ul className="space-y-1">
                          {dayEvents.map((e) => (
                            <li key={e.id}>
                              <EventChip event={e} onOpen={onOpen} className="w-full" />
                            </li>
                          ))}
                        </ul>
                      </Popover>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
