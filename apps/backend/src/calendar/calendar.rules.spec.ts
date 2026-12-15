import {
  canEditEvent,
  canSeeEvent,
  describeWhen,
  diffAttendees,
  eventWindowErrors,
  normalizeAllDay,
  rangeErrors,
  resolveEventWindow,
  scheduleChanged,
  visibleEventWhere,
  type VisibilitySubject,
} from './calendar.rules';

const d = (iso: string) => new Date(iso);

describe('rangeErrors', () => {
  it('accepts an ordered window of up to 62 days', () => {
    expect(rangeErrors(d('2026-01-01T00:00:00Z'), d('2026-03-04T00:00:00Z'))).toEqual([]);
  });

  it('rejects windows longer than 62 days', () => {
    expect(rangeErrors(d('2026-01-01T00:00:00Z'), d('2026-03-04T00:00:01Z'))).toEqual([{ field: 'to', message: expect.stringMatching(/62 days/) }]);
  });

  it('rejects empty, reversed and invalid windows', () => {
    expect(rangeErrors(d('2026-01-02T00:00:00Z'), d('2026-01-02T00:00:00Z'))[0]?.field).toBe('to');
    expect(rangeErrors(d('2026-01-03T00:00:00Z'), d('2026-01-02T00:00:00Z'))[0]?.field).toBe('to');
    expect(rangeErrors(d('nope'), d('2026-01-02T00:00:00Z'))[0]?.field).toBe('from');
    expect(rangeErrors(d('2026-01-02T00:00:00Z'), d('nope'))[0]?.field).toBe('to');
  });
});

describe('normalizeAllDay', () => {
  it('floors the start and ceils the end to UTC midnight', () => {
    const { startsAt, endsAt } = normalizeAllDay(d('2026-12-15T13:45:00Z'), d('2026-12-16T09:00:00Z'));
    expect(startsAt.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(endsAt.toISOString()).toBe('2026-12-17T00:00:00.000Z');
  });

  it('keeps an end already on a day boundary (exclusive end)', () => {
    const { endsAt } = normalizeAllDay(d('2026-12-15T00:00:00Z'), d('2026-12-16T00:00:00Z'));
    expect(endsAt.toISOString()).toBe('2026-12-16T00:00:00.000Z');
  });

  it('always covers at least one day', () => {
    const { startsAt, endsAt } = normalizeAllDay(d('2026-12-15T10:00:00Z'), d('2026-12-15T10:00:00Z'));
    expect(startsAt.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(endsAt.toISOString()).toBe('2026-12-16T00:00:00.000Z');
  });
});

describe('event window', () => {
  it('requires the end after the start', () => {
    expect(eventWindowErrors(d('2026-12-15T10:00:00Z'), d('2026-12-15T10:00:00Z'))).toEqual([{ field: 'endsAt', message: 'The event must end after it starts' }]);
    expect(eventWindowErrors(d('2026-12-15T10:00:00Z'), d('2026-12-15T09:00:00Z'))[0]?.field).toBe('endsAt');
  });

  it('limits events to 14 days', () => {
    expect(eventWindowErrors(d('2026-12-01T00:00:00Z'), d('2026-12-15T00:00:00Z'))).toEqual([]);
    expect(eventWindowErrors(d('2026-12-01T00:00:00Z'), d('2026-12-15T00:00:01Z'))[0]?.message).toMatch(/14 days/);
  });

  it('normalises all-day input before validating', () => {
    const allDay = resolveEventWindow({ startsAt: '2026-12-15T10:00:00Z', endsAt: '2026-12-15T09:00:00Z', allDay: true });
    expect(allDay.errors).toEqual([]);
    expect(allDay.endsAt.toISOString()).toBe('2026-12-16T00:00:00.000Z');
    const timed = resolveEventWindow({ startsAt: '2026-12-15T10:00:00Z', endsAt: '2026-12-15T09:00:00Z', allDay: false });
    expect(timed.errors).toHaveLength(1);
  });
});

describe('visibility rules', () => {
  const member = { id: 'me', manager: false };
  const manager = { id: 'boss', manager: true };
  const event = (visibility: VisibilitySubject['visibility'], attendeeIds: string[] = []): VisibilitySubject => ({ organizerId: 'org', visibility, attendeeIds });

  it('organisers and attendees always see the event', () => {
    for (const v of ['PRIVATE', 'ATTENDEES', 'WORKSPACE'] as const) {
      expect(canSeeEvent({ id: 'org', manager: false }, event(v))).toBe(true);
      expect(canSeeEvent(member, event(v, ['me']))).toBe(true);
    }
  });

  it('outsiders only see WORKSPACE events', () => {
    expect(canSeeEvent(member, event('WORKSPACE'))).toBe(true);
    expect(canSeeEvent(member, event('ATTENDEES'))).toBe(false);
    expect(canSeeEvent(member, event('PRIVATE'))).toBe(false);
  });

  it('managers see everything except other people’s private events', () => {
    expect(canSeeEvent(manager, event('ATTENDEES'))).toBe(true);
    expect(canSeeEvent(manager, event('WORKSPACE'))).toBe(true);
    expect(canSeeEvent(manager, event('PRIVATE'))).toBe(false);
    expect(canSeeEvent(manager, event('PRIVATE', ['boss']))).toBe(true);
  });

  it('only organisers and managers who can see the event may edit it', () => {
    expect(canEditEvent({ id: 'org', manager: false }, event('PRIVATE'))).toBe(true);
    expect(canEditEvent(member, event('WORKSPACE', ['me']))).toBe(false);
    expect(canEditEvent(manager, event('ATTENDEES'))).toBe(true);
    expect(canEditEvent(manager, event('PRIVATE'))).toBe(false);
  });

  it('builds the matching database filter', () => {
    expect(visibleEventWhere(member).OR[2]).toEqual({ visibility: 'WORKSPACE' });
    expect(visibleEventWhere(manager).OR[2]).toEqual({ visibility: { not: 'PRIVATE' } });
    expect(visibleEventWhere(member).OR.slice(0, 2)).toEqual([{ organizerId: 'me' }, { attendees: { some: { userId: 'me' } } }]);
  });
});

describe('attendee and schedule changes', () => {
  it('diffs attendee lists and never includes the organiser', () => {
    expect(diffAttendees(['a', 'b'], ['b', 'c', 'org', 'c'], 'org')).toEqual({ added: ['c'], kept: ['b'], removed: ['a'] });
  });

  it('detects schedule changes', () => {
    const base = { startsAt: d('2026-12-15T10:00:00Z'), endsAt: d('2026-12-15T11:00:00Z'), allDay: false };
    expect(scheduleChanged(base, { ...base, startsAt: d('2026-12-15T10:00:00Z') })).toBe(false);
    expect(scheduleChanged(base, { ...base, endsAt: d('2026-12-15T12:00:00Z') })).toBe(true);
    expect(scheduleChanged(base, { ...base, allDay: true })).toBe(true);
  });

  it('describes when an event happens', () => {
    expect(describeWhen({ startsAt: d('2026-12-15T09:30:00Z'), endsAt: d('2026-12-15T10:00:00Z'), allDay: false })).toBe('Tue, 15 Dec 2026 09:30 – 10:00 UTC');
    expect(describeWhen({ startsAt: d('2026-12-15T00:00:00Z'), endsAt: d('2026-12-16T00:00:00Z'), allDay: true })).toBe('Tue, 15 Dec 2026 (all day)');
    expect(describeWhen({ startsAt: d('2026-12-15T00:00:00Z'), endsAt: d('2026-12-18T00:00:00Z'), allDay: true })).toBe('Tue, 15 Dec 2026 – Thu, 17 Dec 2026 (all day)');
  });
});
