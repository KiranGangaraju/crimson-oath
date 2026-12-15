import type { NestExpressApplication } from '@nestjs/platform-express';
import type { PrismaService } from '../src/database/prisma.service';
import { ADMIN, type Client, createApp, provisionUser, signedIn } from './helpers';

const DAY = 86_400_000;

describe('Calendar events (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: Client;
  let organiser: Client;
  let guest: Client;
  let outsider: Client;
  let organiserId: string;
  let guestId: string;
  let outsiderId: string;

  /** A fixed slot well in the future, aligned to a UTC day so all-day maths is easy to read. */
  const base = new Date(Math.ceil((Date.now() + 30 * DAY) / DAY) * DAY);
  const at = (days: number, hours = 0) => new Date(base.getTime() + days * DAY + hours * 3_600_000).toISOString();

  const payload = (overrides: Record<string, unknown> = {}) => ({
    title: 'Sprint planning',
    description: 'Bring your estimates',
    location: 'Room 4',
    startsAt: at(0, 9),
    endsAt: at(0, 10),
    allDay: false,
    color: 'ocean',
    visibility: 'ATTENDEES',
    attendeeIds: [guestId],
    ...overrides,
  });

  const create = async (client: Client, overrides: Record<string, unknown> = {}) =>
    (await client.post('/events', payload(overrides)).expect(201)).body.data as { id: string; [key: string]: unknown };

  const notificationsFor = (userId: string, type: string) => prisma.notification.findMany({ where: { userId, type }, orderBy: { createdAt: 'asc' } });

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    admin = await signedIn(app, ADMIN.email, ADMIN.password);
    organiser = await provisionUser(app, admin, 'member', 'cora.organiser@vellum.test');
    guest = await provisionUser(app, admin, 'member', 'gus.guest@vellum.test');
    outsider = await provisionUser(app, admin, 'member', 'oscar.outsider@vellum.test');
    organiserId = (await organiser.get('/auth/me').expect(200)).body.data.id;
    guestId = (await guest.get('/auth/me').expect(200)).body.data.id;
    outsiderId = (await outsider.get('/auth/me').expect(200)).body.data.id;
  });
  afterAll(async () => app.close());

  it('creates an event, invites attendees and notifies them', async () => {
    const event = await create(organiser, { attendeeIds: [guestId, organiserId] });
    expect(event).toMatchObject({
      title: 'Sprint planning',
      description: 'Bring your estimates',
      location: 'Room 4',
      startsAt: at(0, 9),
      endsAt: at(0, 10),
      allDay: false,
      color: 'ocean',
      visibility: 'ATTENDEES',
      isOrganizer: true,
      canEdit: true,
      myResponse: null,
      project: null,
    });
    // The organiser is never an attendee row.
    expect(event.attendees).toEqual([expect.objectContaining({ user: expect.objectContaining({ id: guestId }), response: 'PENDING', respondedAt: null })]);

    const invites = await notificationsFor(guestId, 'event.invited');
    expect(invites.at(-1)).toMatchObject({ link: `/calendar?event=${event.id}`, actorId: organiserId });
    expect(invites.at(-1)?.title).toContain('Sprint planning');
    expect(await notificationsFor(organiserId, 'event.invited')).toHaveLength(0);

    const seen = await guest.get(`/events/${event.id}`).expect(200);
    expect(seen.body.data).toMatchObject({ isOrganizer: false, canEdit: false, myResponse: 'PENDING' });
  });

  it('validates the time window, attendees and colour', async () => {
    const reversed = await organiser.post('/events', payload({ startsAt: at(0, 10), endsAt: at(0, 9) })).expect(400);
    expect(reversed.body.error.details[0].field).toBe('endsAt');
    const tooLong = await organiser.post('/events', payload({ startsAt: at(0), endsAt: at(15) })).expect(400);
    expect(tooLong.body.error.details[0].message).toMatch(/14 days/);
    await organiser.post('/events', payload({ attendeeIds: ['00000000-0000-4000-8000-000000000000'] })).expect(400);
    await organiser.post('/events', payload({ color: 'neon' })).expect(400);
    await organiser.post('/events', payload({ title: '   ' })).expect(400);
    await organiser.post('/events', payload({ attendeeIds: Array.from({ length: 51 }, () => crypto.randomUUID()) })).expect(400);
    await organiser.post('/events', payload({ organizerId: outsiderId })).expect(400);
  });

  it('normalises all-day events to whole UTC days', async () => {
    const event = await create(organiser, { allDay: true, startsAt: at(1, 13), endsAt: at(2, 5), attendeeIds: [] });
    expect(event).toMatchObject({ allDay: true, startsAt: at(1), endsAt: at(3) });
  });

  it('links only projects the organiser belongs to', async () => {
    const project = await prisma.project.create({
      data: { key: 'CALX', name: 'Calendar launch', color: 'forest', ownerId: organiserId, members: { create: [{ userId: organiserId, role: 'OWNER' }] } },
    });
    const linked = await create(organiser, { projectId: project.id });
    expect(linked.project).toEqual({ id: project.id, key: 'CALX', name: 'Calendar launch', color: 'forest' });
    const denied = await outsider.post('/events', payload({ projectId: project.id, attendeeIds: [] })).expect(400);
    expect(denied.body.error.details[0].field).toBe('projectId');

    const options = await organiser.get('/events/projects').expect(200);
    expect(options.body.data.map((p: { id: string }) => p.id)).toContain(project.id);
    expect((await outsider.get('/events/projects').expect(200)).body.data).toEqual([]);
  });

  it('hides events from people who cannot see them', async () => {
    const attendeesOnly = await create(organiser, { title: 'Attendees only' });
    const privateEvent = await create(organiser, { title: 'Private chat', visibility: 'PRIVATE' });
    const open = await create(organiser, { title: 'Town hall', visibility: 'WORKSPACE', attendeeIds: [] });

    await outsider.get(`/events/${attendeesOnly.id}`).expect(404);
    await outsider.get(`/events/${attendeesOnly.id}/ics`).expect(404);
    await outsider.put(`/events/${attendeesOnly.id}`, payload()).expect(404);
    await outsider.patch(`/events/${attendeesOnly.id}`, { startsAt: at(0, 11), endsAt: at(0, 12) }).expect(404);
    await outsider.delete(`/events/${attendeesOnly.id}`).expect(404);
    await outsider.get(`/events/${open.id}`).expect(200);

    const range = `/events?from=${encodeURIComponent(at(-1))}&to=${encodeURIComponent(at(7))}`;
    const outsiderIds = (await outsider.get(range).expect(200)).body.data.map((e: { id: string }) => e.id);
    expect(outsiderIds).toContain(open.id);
    expect(outsiderIds).not.toContain(attendeesOnly.id);
    expect(outsiderIds).not.toContain(privateEvent.id);

    // calendar.manage sees everything except other people's private events.
    const adminIds = (await admin.get(range).expect(200)).body.data.map((e: { id: string }) => e.id);
    expect(adminIds).toEqual(expect.arrayContaining([open.id, attendeesOnly.id]));
    expect(adminIds).not.toContain(privateEvent.id);
    await admin.get(`/events/${privateEvent.id}`).expect(404);
    const managed = await admin.get(`/events/${attendeesOnly.id}`).expect(200);
    expect(managed.body.data.canEdit).toBe(true);

    // Attendees can see but not change.
    await guest.get(`/events/${privateEvent.id}`).expect(200);
    await guest.put(`/events/${privateEvent.id}`, payload()).expect(403);
    await guest.delete(`/events/${privateEvent.id}`).expect(403);
  });

  it('enforces the range limits', async () => {
    await organiser.get('/events').expect(400);
    await organiser.get(`/events?from=${encodeURIComponent(at(0))}&to=${encodeURIComponent(at(63))}`).expect(400);
    await organiser.get(`/events?from=${encodeURIComponent(at(2))}&to=${encodeURIComponent(at(1))}`).expect(400);
    await organiser.get(`/events?from=yesterday&to=${encodeURIComponent(at(1))}`).expect(400);
    await organiser.get(`/events?from=${encodeURIComponent(at(0))}&to=${encodeURIComponent(at(62))}`).expect(200);
  });

  it('returns events overlapping the range, including ones that started before it', async () => {
    const long = await create(organiser, { title: 'Offsite', startsAt: at(10, 12), endsAt: at(12, 12), attendeeIds: [] });
    const inside = (await organiser.get(`/events?from=${encodeURIComponent(at(11))}&to=${encodeURIComponent(at(11, 6))}`).expect(200)).body.data;
    expect(inside.map((e: { id: string }) => e.id)).toContain(long.id);
    const after = (await organiser.get(`/events?from=${encodeURIComponent(at(12, 12))}&to=${encodeURIComponent(at(13))}`).expect(200)).body.data;
    expect(after.map((e: { id: string }) => e.id)).not.toContain(long.id);
  });

  it('applies RSVP rules', async () => {
    const event = await create(organiser, { title: 'Retro' });
    const replied = await guest.put(`/events/${event.id}/rsvp`, { response: 'ACCEPTED' }).expect(200);
    expect(replied.body.data.myResponse).toBe('ACCEPTED');
    expect(replied.body.data.attendees[0].respondedAt).toEqual(expect.any(String));

    await guest.put(`/events/${event.id}/rsvp`, { response: 'PENDING' }).expect(400);
    await guest.put(`/events/${event.id}/rsvp`, { response: 'MAYBE' }).expect(400);
    await organiser.put(`/events/${event.id}/rsvp`, { response: 'ACCEPTED' }).expect(403);
    await outsider.put(`/events/${event.id}/rsvp`, { response: 'ACCEPTED' }).expect(404);

    const open = await create(organiser, { title: 'Open house', visibility: 'WORKSPACE', attendeeIds: [] });
    await outsider.put(`/events/${open.id}/rsvp`, { response: 'ACCEPTED' }).expect(403);

    const activity = await prisma.activityLog.findMany({ where: { entityType: 'event', entityId: event.id } });
    expect(activity.map((a) => a.action)).toEqual(expect.arrayContaining(['event.created', 'event.rsvp']));
  });

  it('replaces an event, resetting RSVPs when the time changes and notifying everyone affected', async () => {
    const event = await create(organiser, { title: 'Design review' });
    await guest.put(`/events/${event.id}/rsvp`, { response: 'TENTATIVE' }).expect(200);

    // Same time: RSVPs survive; the guest hears about the update and the outsider is invited.
    const renamed = await organiser.put(`/events/${event.id}`, payload({ title: 'Design review v2', attendeeIds: [guestId, outsiderId] })).expect(200);
    expect(renamed.body.data.title).toBe('Design review v2');
    const responses = Object.fromEntries(renamed.body.data.attendees.map((a: { user: { id: string }; response: string }) => [a.user.id, a.response]));
    expect(responses).toEqual({ [guestId]: 'TENTATIVE', [outsiderId]: 'PENDING' });
    expect((await notificationsFor(guestId, 'event.updated')).some((n) => n.link === `/calendar?event=${event.id}`)).toBe(true);
    expect((await notificationsFor(outsiderId, 'event.invited')).some((n) => n.link === `/calendar?event=${event.id}`)).toBe(true);

    // New time: RSVPs reset.
    const moved = await organiser.put(`/events/${event.id}`, payload({ title: 'Design review v2', startsAt: at(1, 14), endsAt: at(1, 15), attendeeIds: [guestId] })).expect(200);
    expect(moved.body.data.attendees).toEqual([expect.objectContaining({ response: 'PENDING', respondedAt: null })]);
    await outsider.get(`/events/${event.id}`).expect(404);

    // Description and location can be cleared by a full replace.
    const cleared = await organiser.put(`/events/${event.id}`, payload({ description: '', location: undefined, startsAt: at(1, 14), endsAt: at(1, 15) })).expect(200);
    expect(cleared.body.data).toMatchObject({ description: null, location: null });
  });

  it('reschedules with PATCH (drag and drop)', async () => {
    const event = await create(organiser, { title: 'Standup' });
    await guest.put(`/events/${event.id}/rsvp`, { response: 'ACCEPTED' }).expect(200);
    const before = (await notificationsFor(guestId, 'event.updated')).length;

    const moved = await organiser.patch(`/events/${event.id}`, { startsAt: at(3, 9), endsAt: at(3, 10) }).expect(200);
    expect(moved.body.data).toMatchObject({ startsAt: at(3, 9), endsAt: at(3, 10), allDay: false, title: 'Standup' });
    expect(moved.body.data.attendees[0].response).toBe('PENDING');
    expect((await notificationsFor(guestId, 'event.updated')).length).toBe(before + 1);

    const toAllDay = await organiser.patch(`/events/${event.id}`, { startsAt: at(4, 9), endsAt: at(4, 10), allDay: true }).expect(200);
    expect(toAllDay.body.data).toMatchObject({ allDay: true, startsAt: at(4), endsAt: at(5) });

    await organiser.patch(`/events/${event.id}`, { startsAt: at(4, 10), endsAt: at(4, 9), allDay: false }).expect(400);
    await organiser.patch(`/events/${event.id}`, { startsAt: at(4), endsAt: at(20) }).expect(400);
    await organiser.patch(`/events/${event.id}`, { startsAt: at(4), endsAt: at(5), title: 'Nope' }).expect(400);
    await guest.patch(`/events/${event.id}`, { startsAt: at(5, 9), endsAt: at(5, 10) }).expect(403);
  });

  it('lets a manager edit someone else’s event and tells the organiser', async () => {
    const event = await create(organiser, { title: 'Budget sync' });
    await admin.patch(`/events/${event.id}`, { startsAt: at(6, 9), endsAt: at(6, 10) }).expect(200);
    expect((await notificationsFor(organiserId, 'event.updated')).some((n) => n.link === `/calendar?event=${event.id}`)).toBe(true);
  });

  it('deletes an event after notifying attendees', async () => {
    const event = await create(organiser, { title: 'Farewell lunch' });
    await organiser.delete(`/events/${event.id}`).expect(204);
    await organiser.get(`/events/${event.id}`).expect(404);
    const cancelled = await notificationsFor(guestId, 'event.cancelled');
    expect(cancelled.some((n) => n.title.includes('Farewell lunch'))).toBe(true);
    const deleted = await prisma.activityLog.findFirst({ where: { action: 'event.deleted', entityId: event.id } });
    expect(deleted).toMatchObject({ actorId: organiserId, entityLabel: 'Farewell lunch' });
  });

  it('downloads a valid .ics file', async () => {
    const event = await create(organiser, { title: 'Launch; party, v2', description: 'Line 1\nLine 2' });
    const res = await guest.get(`/events/${event.id}/ics`).expect(200);
    expect(res.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="launch-party-v2\.ics"/);
    expect(res.headers['cache-control']).toBe('private, no-store');
    const text = res.text;
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(text).toContain(`UID:${event.id}@vellum\r\n`);
    expect(text).toContain('SUMMARY:Launch\\; party\\, v2\r\n');
    expect(text).toContain('DESCRIPTION:Line 1\\nLine 2\r\n');
    expect(text.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
  });

  it('lists my upcoming events, leaving out declined ones', async () => {
    const accepted = await create(organiser, { title: 'Soon', startsAt: at(-20, 9), endsAt: at(-20, 10) });
    const declined = await create(organiser, { title: 'Skip', startsAt: at(-20, 11), endsAt: at(-20, 12) });
    await guest.put(`/events/${declined.id}/rsvp`, { response: 'DECLINED' }).expect(200);
    const upcoming = await guest.get('/events/upcoming?limit=20').expect(200);
    const ids = upcoming.body.data.map((e: { id: string }) => e.id);
    expect(ids).toContain(accepted.id);
    expect(ids).not.toContain(declined.id);
    expect(ids.length).toBeLessThanOrEqual(20);
    await guest.get('/events/upcoming?limit=0').expect(400);
    await guest.get('/events/upcoming?limit=21').expect(400);
    const starts = upcoming.body.data.map((e: { startsAt: string }) => e.startsAt);
    expect([...starts].sort()).toEqual(starts);
  });

  it('treats malformed ids as not found', async () => {
    await organiser.get('/events/not-a-uuid').expect(404);
  });
});
