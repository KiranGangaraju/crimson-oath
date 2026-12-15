import { describe, expect, it } from 'vitest';
import type { CalendarEventItem } from '@vellum/shared';
import { eventFormSchema, eventWindowFromForm } from '@vellum/shared';
import { addMonths, dayToKey, eventDays, keyToDay, layoutDay, layoutRow, monthGrid, shiftByDays, weekStart } from '@/features/calendar/dates';

const event = (id: string, startsAt: string, endsAt: string, allDay = false): CalendarEventItem => ({
  id,
  title: id,
  description: null,
  location: null,
  startsAt,
  endsAt,
  allDay,
  color: 'ocean',
  visibility: 'ATTENDEES',
  organizer: { id: 'o', fullName: 'O', email: 'o@x.io', avatarUrl: null },
  project: null,
  attendees: [],
  myResponse: null,
  isOrganizer: true,
  canEdit: true,
  createdAt: startsAt,
  updatedAt: startsAt,
});

describe('calendar dates', () => {
  it('builds a Monday-first 6x7 month grid', () => {
    const grid = monthGrid(keyToDay('2026-12-15'));
    expect(grid.days).toHaveLength(42);
    expect(dayToKey(grid.first)).toBe('2026-11-30');
    expect(weekStart(keyToDay('2026-12-20'))).toBe(keyToDay('2026-12-14'));
  });

  it('clamps month arithmetic', () => {
    expect(dayToKey(addMonths(keyToDay('2026-01-31'), 1))).toBe('2026-02-28');
  });

  it('treats all-day events as floating dates with exclusive ends', () => {
    const e = event('a', '2026-12-15T00:00:00.000Z', '2026-12-17T00:00:00.000Z', true);
    expect(eventDays(e)).toEqual({ first: keyToDay('2026-12-15'), last: keyToDay('2026-12-16') });
    expect(shiftByDays(e, 2)).toEqual({ startsAt: '2026-12-17T00:00:00.000Z', endsAt: '2026-12-19T00:00:00.000Z' });
  });

  it('stacks overlapping events into lanes and counts overflow', () => {
    const row = keyToDay('2026-12-14');
    const events = [
      event('long', '2026-12-14T00:00:00.000Z', '2026-12-17T00:00:00.000Z', true),
      event('b', '2026-12-15T00:00:00.000Z', '2026-12-16T00:00:00.000Z', true),
      event('c', '2026-12-15T00:00:00.000Z', '2026-12-16T00:00:00.000Z', true),
    ];
    const { segments, hidden } = layoutRow(events, row, 2);
    expect(segments.find((s) => s.event.id === 'long')).toMatchObject({ col: 0, span: 3, lane: 0 });
    expect(segments).toHaveLength(2);
    expect(hidden[1]).toBe(1);
  });

  it('places overlapping timed events side by side', () => {
    const day = keyToDay('2026-12-15');
    const at = (h: number) => new Date(2026, 11, 15, h).toISOString();
    const blocks = layoutDay([event('x', at(9), at(11)), event('y', at(10), at(12)), event('z', at(13), at(14))], day);
    expect(blocks.map((b) => [b.event.id, b.column, b.columns])).toEqual([
      ['x', 0, 2],
      ['y', 1, 2],
      ['z', 0, 1],
    ]);
  });
});

describe('event form schema', () => {
  const base = { title: 'Plan', description: '', location: '', allDay: false, startDate: '2026-12-15', startTime: '09:00', endDate: '2026-12-15', endTime: '10:00', color: 'ocean' as const, visibility: 'ATTENDEES' as const, attendeeIds: [], projectId: '' };

  it('accepts a valid event and builds an exclusive all-day window', () => {
    expect(eventFormSchema.safeParse(base).success).toBe(true);
    expect(eventWindowFromForm({ ...base, allDay: true })).toEqual({ startsAt: '2026-12-15T00:00:00.000Z', endsAt: '2026-12-16T00:00:00.000Z' });
  });

  it('rejects reversed and overly long events', () => {
    expect(eventFormSchema.safeParse({ ...base, endTime: '08:00' }).success).toBe(false);
    expect(eventFormSchema.safeParse({ ...base, endDate: '2026-12-30' }).success).toBe(false);
  });
});
