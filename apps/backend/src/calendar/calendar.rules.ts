import { CALENDAR_LIMITS, type EventVisibility, type FieldError } from '@vellum/shared';

export const DAY_MS = 86_400_000;

/** Midnight UTC of the day containing the instant. */
export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * All-day events are stored as whole UTC days: [first day 00:00Z, day after the last 00:00Z).
 * The start is floored and the end is ceiled, and an all-day event always covers at least one day.
 */
export function normalizeAllDay(startsAt: Date, endsAt: Date): { startsAt: Date; endsAt: Date } {
  const start = startOfUtcDay(startsAt);
  const flooredEnd = startOfUtcDay(endsAt);
  let end = flooredEnd.getTime() === endsAt.getTime() ? flooredEnd : new Date(flooredEnd.getTime() + DAY_MS);
  if (end.getTime() <= start.getTime()) end = new Date(start.getTime() + DAY_MS);
  return { startsAt: start, endsAt: end };
}

/** Validates an event window (after any all-day normalisation). Returns field errors, empty when valid. */
export function eventWindowErrors(startsAt: Date, endsAt: Date): FieldError[] {
  if (Number.isNaN(startsAt.getTime())) return [{ field: 'startsAt', message: 'Enter a valid start' }];
  if (Number.isNaN(endsAt.getTime())) return [{ field: 'endsAt', message: 'Enter a valid end' }];
  const duration = endsAt.getTime() - startsAt.getTime();
  if (duration <= 0) return [{ field: 'endsAt', message: 'The event must end after it starts' }];
  if (duration > CALENDAR_LIMITS.durationMaxDays * DAY_MS) {
    return [{ field: 'endsAt', message: `An event can last at most ${CALENDAR_LIMITS.durationMaxDays} days` }];
  }
  return [];
}

/** Applies all-day normalisation when needed, then validates. */
export function resolveEventWindow(input: { startsAt: string; endsAt: string; allDay: boolean }): { startsAt: Date; endsAt: Date; errors: FieldError[] } {
  let startsAt = new Date(input.startsAt);
  let endsAt = new Date(input.endsAt);
  if (input.allDay && !Number.isNaN(startsAt.getTime()) && !Number.isNaN(endsAt.getTime())) {
    ({ startsAt, endsAt } = normalizeAllDay(startsAt, endsAt));
  }
  return { startsAt, endsAt, errors: eventWindowErrors(startsAt, endsAt) };
}

/** Validates the GET /events window: both ends present, ordered, and at most `rangeMaxDays` apart. */
export function rangeErrors(from: Date, to: Date): FieldError[] {
  if (Number.isNaN(from.getTime())) return [{ field: 'from', message: 'Enter a valid start of range' }];
  if (Number.isNaN(to.getTime())) return [{ field: 'to', message: 'Enter a valid end of range' }];
  if (to.getTime() <= from.getTime()) return [{ field: 'to', message: 'The range must end after it starts' }];
  if (to.getTime() - from.getTime() > CALENDAR_LIMITS.rangeMaxDays * DAY_MS) {
    return [{ field: 'to', message: `The range can span at most ${CALENDAR_LIMITS.rangeMaxDays} days` }];
  }
  return [];
}

export interface Viewer {
  id: string;
  /** Holds calendar.manage. */
  manager: boolean;
}

export interface VisibilitySubject {
  organizerId: string;
  visibility: EventVisibility;
  attendeeIds: readonly string[];
}

/**
 * Who sees an event:
 * - its organiser and attendees always;
 * - everyone when it is WORKSPACE;
 * - calendar managers when it is not PRIVATE (other people's private events stay private, even to managers).
 */
export function canSeeEvent(viewer: Viewer, event: VisibilitySubject): boolean {
  if (event.organizerId === viewer.id || event.attendeeIds.includes(viewer.id)) return true;
  if (event.visibility === 'WORKSPACE') return true;
  return viewer.manager && event.visibility !== 'PRIVATE';
}

/** Organisers can always edit their events; managers can edit any event they can see. */
export function canEditEvent(viewer: Viewer, event: VisibilitySubject): boolean {
  return event.organizerId === viewer.id || (viewer.manager && canSeeEvent(viewer, event));
}

/** The Prisma-shaped filter equivalent to `canSeeEvent`. Kept beside it so the two cannot drift apart. */
export function visibleEventWhere(viewer: Viewer) {
  return {
    OR: [
      { organizerId: viewer.id },
      { attendees: { some: { userId: viewer.id } } },
      viewer.manager ? { visibility: { not: 'PRIVATE' as const } } : { visibility: 'WORKSPACE' as const },
    ],
  };
}

/** True when the schedule moved, which invalidates earlier RSVPs. */
export function scheduleChanged(
  before: { startsAt: Date; endsAt: Date; allDay: boolean },
  after: { startsAt: Date; endsAt: Date; allDay: boolean },
): boolean {
  return before.startsAt.getTime() !== after.startsAt.getTime() || before.endsAt.getTime() !== after.endsAt.getTime() || before.allDay !== after.allDay;
}

/** Splits a new attendee list against the current one. The organiser is never an attendee. */
export function diffAttendees(current: readonly string[], next: readonly string[], organizerId: string): { added: string[]; kept: string[]; removed: string[] } {
  const wanted = [...new Set(next)].filter((id) => id !== organizerId);
  return {
    added: wanted.filter((id) => !current.includes(id)),
    kept: wanted.filter((id) => current.includes(id)),
    removed: current.filter((id) => !wanted.includes(id)),
  };
}

const whenDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const whenTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });

/** Human summary of when an event happens, for notification bodies (the server does not know the reader's zone). */
export function describeWhen(event: { startsAt: Date; endsAt: Date; allDay: boolean }): string {
  if (event.allDay) {
    const last = new Date(event.endsAt.getTime() - DAY_MS);
    const first = whenDate.format(event.startsAt);
    return last.getTime() <= event.startsAt.getTime() ? `${first} (all day)` : `${first} – ${whenDate.format(last)} (all day)`;
  }
  const sameDay = startOfUtcDay(event.startsAt).getTime() === startOfUtcDay(event.endsAt).getTime();
  const start = `${whenDate.format(event.startsAt)} ${whenTime.format(event.startsAt)}`;
  const end = sameDay ? whenTime.format(event.endsAt) : `${whenDate.format(event.endsAt)} ${whenTime.format(event.endsAt)}`;
  return `${start} – ${end} UTC`;
}
