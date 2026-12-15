import type { NestExpressApplication } from '@nestjs/platform-express';
import { NOTIFICATION_TYPE_VALUES } from '@vellum/shared';
import { ADMIN, type Client, createApp, fixtures, provisionUser, signedIn } from './helpers';

interface Item {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  actor: { id: string; fullName: string; avatarUrl: string | null } | null;
}

describe('Notifications center (integration)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let alice: Client;
  let bob: Client;
  let adminId: string;
  let aliceId: string;
  let bobId: string;

  beforeAll(async () => {
    ({ app } = await createApp());
    admin = await signedIn(app, ADMIN.email, ADMIN.password);
    alice = await provisionUser(app, admin, 'member', 'nia.notify@vellum.test');
    bob = await provisionUser(app, admin, 'member', 'noel.notify@vellum.test');
    adminId = (await admin.get('/auth/me').expect(200)).body.data.id;
    aliceId = (await alice.get('/auth/me').expect(200)).body.data.id;
    bobId = (await bob.get('/auth/me').expect(200)).body.data.id;
  });
  afterAll(async () => app.close());

  const items = async (client: Client, query = '') => (await client.get(`/notifications?pageSize=100${query}`).expect(200)).body.data as Item[];
  const unread = async (client: Client) => (await client.get('/notifications/unread-count').expect(200)).body.data.count as number;

  it('only lets holders of notifications.broadcast send announcements, to active members except the sender', async () => {
    await alice.post('/notifications/broadcast', { title: 'Hello', body: 'From a member' }).expect(403);

    const before = await unread(admin);
    const res = await admin.post('/notifications/broadcast', { title: 'Office closed Friday', body: 'Enjoy the long weekend.', link: '/calendar' }).expect(201);
    expect(res.body.data.recipients).toBeGreaterThanOrEqual(2);
    expect(await unread(admin)).toBe(before);

    const [announcement] = await items(alice, '&type=system.announcement');
    expect(announcement).toMatchObject({ title: 'Office closed Friday', body: 'Enjoy the long weekend.', link: '/calendar', read: false });
    expect(announcement.actor).toMatchObject({ id: adminId, fullName: expect.any(String) });
    expect(announcement.actor).not.toHaveProperty('email');

    const activity = await admin.get('/activity?action=notification.broadcast').expect(200);
    expect(activity.body.data[0]).toMatchObject({ action: 'notification.broadcast', entityLabel: 'Office closed Friday' });
  });

  it('rejects announcements with links outside the app and invalid fields', async () => {
    for (const link of ['https://evil.test', '//evil.test', 'javascript:alert(1)', 'documents', '/\\evil.test']) {
      const res = await admin.post('/notifications/broadcast', { title: 'Phish', body: 'Click', link }).expect(400);
      expect(res.body.error.details[0].field).toBe('link');
    }
    await admin.post('/notifications/broadcast', { title: 'x', body: 'Too short a title' }).expect(400);
    await admin.post('/notifications/broadcast', { title: 'No body', body: '   ' }).expect(400);
    await admin.post('/notifications/broadcast', { title: 'Extra', body: 'Field', audience: 'all' }).expect(400);
    await admin.post('/notifications/broadcast', { title: 'Empty link is fine', body: 'No link', link: '' }).expect(201);
  });

  it('notifies people when a document is shared with them, once per new share', async () => {
    const shared = await alice.upload('post', '/documents', { buffer: fixtures.pdf, name: 'brief.pdf' }, { title: 'Launch brief', visibility: 'SHARED', sharedWithIds: bobId }).expect(201);
    const docId = shared.body.data.id as string;
    let docs = await items(bob, '&type=document.shared');
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ link: `/documents/${docId}`, read: false });
    expect(docs[0].title).toContain('Launch brief');
    expect(docs[0].actor?.id).toBe(aliceId);

    // Editing without changing the share list does not notify again; the owner is never notified.
    await alice.patch(`/documents/${docId}`, { title: 'Launch brief v2' }).expect(200);
    expect(await items(bob, '&type=document.shared')).toHaveLength(1);
    expect(await items(alice, '&type=document.shared')).toHaveLength(0);

    const privateDoc = (await alice.upload('post', '/documents', { buffer: fixtures.pdf, name: 'plan.pdf' }, { title: 'Secret plan' }).expect(201)).body.data.id as string;
    await alice.patch(`/documents/${privateDoc}`, { visibility: 'SHARED', sharedWithIds: [bobId] }).expect(200);
    docs = await items(bob, '&type=document.shared');
    expect(docs).toHaveLength(2);
    expect(docs[0].link).toBe(`/documents/${privateDoc}`);
  });

  it('lists newest first with status and type filters, and validates the query', async () => {
    const all = await items(bob);
    expect(all.length).toBeGreaterThanOrEqual(3);
    expect(all[0].type).toBe('document.shared');
    const res = await bob.get('/notifications?pageSize=1').expect(200);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 1, total: all.length });

    expect((await items(bob, '&type=document.shared')).every((n) => n.type === 'document.shared')).toBe(true);
    expect((await items(bob, '&status=unread')).every((n) => !n.read)).toBe(true);
    expect(await items(bob, '&status=read')).toHaveLength(0);

    await bob.get('/notifications?status=archived').expect(400);
    await bob.get('/notifications?type=task.unknown').expect(400);
  });

  it('marks one notification read or unread and keeps other people out', async () => {
    const [first] = await items(bob, '&type=document.shared');
    const before = await unread(bob);

    const read = await bob.patch(`/notifications/${first.id}`, { read: true }).expect(200);
    expect(read.body.data).toMatchObject({ id: first.id, read: true });
    expect(read.body.data.readAt).toEqual(expect.any(String));
    expect(await unread(bob)).toBe(before - 1);
    expect((await items(bob, '&status=read')).map((n) => n.id)).toEqual([first.id]);

    const again = await bob.patch(`/notifications/${first.id}`, { read: false }).expect(200);
    expect(again.body.data).toMatchObject({ read: false, readAt: null });
    expect(await unread(bob)).toBe(before);

    await bob.patch(`/notifications/${first.id}`, { read: 'yes' }).expect(400);
    await bob.patch(`/notifications/${first.id}`, {}).expect(400);

    // Another member cannot read, toggle or delete it: the id behaves as if it did not exist.
    await alice.patch(`/notifications/${first.id}`, { read: true }).expect(404);
    await alice.delete(`/notifications/${first.id}`).expect(404);
    expect((await items(alice)).some((n) => n.id === first.id)).toBe(false);
    await bob.patch('/notifications/not-a-uuid', { read: true }).expect(404);
    expect(await unread(bob)).toBe(before);
  });

  it('marks everything read in one call', async () => {
    const before = await unread(bob);
    expect(before).toBeGreaterThan(0);
    const res = await bob.post('/notifications/read-all').expect(200);
    expect(res.body.data).toEqual({ updated: before });
    expect(await unread(bob)).toBe(0);
    expect((await bob.post('/notifications/read-all').expect(200)).body.data).toEqual({ updated: 0 });
  });

  it('deletes single notifications and bulk-clears read ones, leaving unread ones alone', async () => {
    const [target] = await items(bob);
    await bob.delete(`/notifications/${target.id}`).expect(204);
    await bob.delete(`/notifications/${target.id}`).expect(404);

    // Bulk delete must be explicit and cannot target unread notifications on their own.
    await bob.delete('/notifications').expect(400);
    await bob.delete('/notifications?status=unread').expect(400);

    await admin.post('/notifications/broadcast', { title: 'Fresh news', body: 'Still unread' }).expect(201);
    const readCount = (await items(bob, '&status=read')).length;
    const cleared = await bob.delete('/notifications?status=read').expect(200);
    expect(cleared.body.data).toEqual({ deleted: readCount });
    const left = await items(bob);
    expect(left.map((n) => n.title)).toEqual(['Fresh news']);

    // Alice's inbox is untouched by Bob's clean-up.
    expect((await items(alice)).length).toBeGreaterThan(0);
  });

  it('round-trips preferences and applies them to delivery', async () => {
    const defaults = await bob.get('/notifications/preferences').expect(200);
    expect(defaults.body.data).toHaveLength(NOTIFICATION_TYPE_VALUES.length);
    expect(defaults.body.data.every((p: { inApp: boolean; email: boolean; label: string }) => p.inApp && !p.email && p.label)).toBe(true);

    const dup = await bob.put('/notifications/preferences', {
      preferences: [
        { type: 'task.assigned', inApp: true, email: true },
        { type: 'task.assigned', inApp: false, email: false },
      ],
    }).expect(400);
    expect(dup.body.error.details[0].field).toBe('preferences.1.type');
    await bob.put('/notifications/preferences', { preferences: [{ type: 'made.up', inApp: true, email: false }] }).expect(400);
    await bob.put('/notifications/preferences', { preferences: [{ type: 'task.assigned', inApp: 'on', email: false }] }).expect(400);
    await bob.put('/notifications/preferences', {}).expect(400);

    const saved = await bob.put('/notifications/preferences', {
      preferences: [
        { type: 'system.announcement', inApp: false, email: false },
        { type: 'task.assigned', inApp: true, email: true },
      ],
    }).expect(200);
    const byType = (rows: { type: string; inApp: boolean; email: boolean }[]) => Object.fromEntries(rows.map((r) => [r.type, r]));
    expect(byType(saved.body.data)['system.announcement']).toMatchObject({ inApp: false, email: false });
    expect(byType(saved.body.data)['task.assigned']).toMatchObject({ inApp: true, email: true });
    const reread = await bob.get('/notifications/preferences').expect(200);
    expect(reread.body.data).toEqual(saved.body.data);

    const bobBefore = await unread(bob);
    const aliceBefore = await unread(alice);
    await admin.post('/notifications/broadcast', { title: 'Quiet hours', body: 'Bob opted out' }).expect(201);
    expect(await unread(bob)).toBe(bobBefore);
    expect(await unread(alice)).toBe(aliceBefore + 1);

    // Replacing with an empty list restores the defaults.
    const reset = await bob.put('/notifications/preferences', { preferences: [] }).expect(200);
    expect(byType(reset.body.data)['system.announcement']).toMatchObject({ inApp: true, email: false });
  });
});
