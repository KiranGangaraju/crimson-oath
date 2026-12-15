'use client';

import { Lock, MapPin, Users } from 'lucide-react';
import type { CSSProperties, DragEvent } from 'react';
import type { CalendarEventItem } from '@vellum/shared';
import { cn } from '@/lib/cn';
import { describeEventTime, formatTime } from './dates';
import { TONES } from './tones';

export const DRAG_TYPE = 'application/x-vellum-event';

interface ChipProps {
  event: CalendarEventItem;
  onOpen: (event: CalendarEventItem) => void;
  onDragStart?: (event: CalendarEventItem, e: DragEvent<HTMLButtonElement>) => void;
  onDragEnd?: () => void;
  dragging?: boolean;
  continuesBefore?: boolean;
  continuesAfter?: boolean;
  className?: string;
  style?: CSSProperties;
}

function dragProps({ event, onDragStart, onDragEnd }: Pick<ChipProps, 'event' | 'onDragStart' | 'onDragEnd'>) {
  if (!onDragStart || !event.canEdit) return {};
  return {
    draggable: true,
    onDragStart: (e: DragEvent<HTMLButtonElement>) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData(DRAG_TYPE, event.id);
      e.dataTransfer.setData('text/plain', event.title);
      onDragStart(event, e);
    },
    onDragEnd,
  };
}

function Label({ event }: { event: CalendarEventItem }) {
  return (
    <span className="sr-only">
      {`, ${describeEventTime(event)}`}
      {event.myResponse === 'PENDING' ? ', awaiting your reply' : ''}
      {event.canEdit ? '. Drag to another day to reschedule, or open it to edit the dates.' : ''}
    </span>
  );
}

/** A one-line chip with a tone bar, used in month rows and the week's all-day lane. */
export function EventChip({ event, onOpen, onDragStart, onDragEnd, dragging, continuesBefore, continuesAfter, className, style }: ChipProps) {
  const tone = TONES[event.color];
  const pending = event.myResponse === 'PENDING';
  const declined = event.myResponse === 'DECLINED';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(event);
      }}
      {...dragProps({ event, onDragStart, onDragEnd })}
      style={style}
      data-event-chip
      className={cn(
        'group/chip relative flex h-[22px] min-w-0 items-center gap-1.5 overflow-hidden pr-1.5 pl-2.5 text-left text-xs leading-none text-ink transition-[background-color,transform,box-shadow,opacity] duration-200',
        'hover:-translate-y-px hover:shadow-card focus-visible:z-20',
        tone.chip,
        continuesBefore ? 'rounded-l-none' : 'rounded-l-md',
        continuesAfter ? 'rounded-r-none' : 'rounded-r-md',
        pending && 'border border-dashed border-line-strong',
        declined && 'opacity-60',
        dragging && 'scale-95 opacity-40',
        event.canEdit && onDragStart && 'cursor-grab active:cursor-grabbing',
        className,
      )}
    >
      {!continuesBefore && <span aria-hidden className={cn('absolute inset-y-0 left-0 w-[3px]', tone.bar)} />}
      {!event.allDay && !continuesBefore && <span className="shrink-0 font-semibold text-ink-2 tabular">{formatTime(event.startsAt)}</span>}
      <span className={cn('truncate font-medium', declined && 'line-through')}>{event.title}</span>
      {event.visibility === 'PRIVATE' && <Lock aria-hidden className="ml-auto size-3 shrink-0 text-ink-3" />}
      <Label event={event} />
    </button>
  );
}

/** A positioned block in the week time grid. */
export function EventBlock({ event, onOpen, onDragStart, onDragEnd, dragging, style, compact }: ChipProps & { compact: boolean }) {
  const tone = TONES[event.color];
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(event);
      }}
      {...dragProps({ event, onDragStart, onDragEnd })}
      style={style}
      data-event-chip
      className={cn(
        'absolute z-10 flex flex-col overflow-hidden rounded-md border border-line py-1 pr-1.5 pl-3 text-left text-xs text-ink shadow-card backdrop-blur-md transition-[transform,box-shadow,opacity] duration-200',
        'hover:z-20 hover:-translate-y-px hover:shadow-pop focus-visible:z-30 animate-pop',
        tone.chip,
        event.myResponse === 'PENDING' && 'border-dashed border-line-strong',
        event.myResponse === 'DECLINED' && 'opacity-60',
        dragging && 'opacity-40',
        event.canEdit && onDragStart && 'cursor-grab active:cursor-grabbing',
      )}
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1', tone.bar)} />
      <span className={cn('truncate font-semibold', event.myResponse === 'DECLINED' && 'line-through')}>{event.title}</span>
      {!compact && (
        <>
          <span className="truncate text-[11px] text-ink-2 tabular" aria-hidden>
            {formatTime(event.startsAt)} – {formatTime(event.endsAt)}
          </span>
          {event.location && (
            <span className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-ink-3" aria-hidden>
              <MapPin className="size-3 shrink-0" />
              {event.location}
            </span>
          )}
          {event.attendees.length > 0 && (
            <span className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-3" aria-hidden>
              <Users className="size-3 shrink-0" />
              {event.attendees.length + 1}
            </span>
          )}
        </>
      )}
      <Label event={event} />
    </button>
  );
}
