import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ADMIN, type Client, createApp, fixtures, provisionUser, signedIn } from './helpers';

describe('Profile, dashboard, activity and health (integration)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let member: Client;

  beforeAll(async () => {
    ({ app } = await createApp());
    admin = await signedIn(app, ADMIN.email, ADMIN.password);
    member = await provisionUser(app, admin, 'member', 'pia.profile@vellum.test');
  });
  afterAll(async () => app.close());

  it('updates personal information with business-rule validation', async () => {
    const ok = await member.patch('/profile', {
      firstName: 'Pia',
      lastName: "O'Neil",
      jobTitle: 'Designer',
      phone: '+44 20 7946 0958',
      timezone: 'Europe/London',
      dateOfBirth: '1990-04-12',
      bio: 'Hello',
    }).expect(200);
    expect(ok.body.data).toMatchObject({ firstName: 'Pia', lastName: "O'Neil", timezone: 'Europe/London', dateOfBirth: '1990-04-12' });

    const young = new Date();
    young.setUTCFullYear(young.getUTCFullYear() - 10);
    const bad = await member.patch('/profile', { dateOfBirth: young.toISOString().slice(0, 10), timezone: 'Mars/Olympus' }).expect(400);
    expect(bad.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(['dateOfBirth', 'timezone']);
    await member.patch('/profile', { phone: 'call me' }).expect(400);
    await member.patch('/profile', { firstName: '<script>' }).expect(400);
    await member.patch('/profile', { email: 'evil@vellum.test' }).expect(400);
    const cleared = await member.patch('/profile', { jobTitle: '', dateOfBirth: '' }).expect(200);
    expect(cleared.body.data).toMatchObject({ jobTitle: null, dateOfBirth: null });
  });

  it('uploads, serves, replaces and removes a verified profile photo', async () => {
    const res = await member.upload('put', '/profile/avatar', { buffer: fixtures.png, name: 'me.png' }).expect(200);
    const url = res.body.data.avatarUrl as string;
    expect(url).toMatch(/^\/users\/[0-9a-f-]+\/avatar\?v=/);
    const img = await member.get(url).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.headers['cache-control']).toContain('private');
    await request(app.getHttpServer()).get(`/api/v1${url}`).expect(401);

    await member.upload('put', '/profile/avatar', { buffer: fixtures.pdf, name: 'me.pdf' }).expect(422);
    await member.upload('put', '/profile/avatar', { buffer: fixtures.exe, name: 'me.png' }).expect(422);
    const big = Buffer.alloc(2 * 1024 * 1024 + 10);
    fixtures.png.copy(big);
    await member.upload('put', '/profile/avatar', { buffer: big, name: 'big.png' }).expect(413);

    const removed = await member.delete('/profile/avatar').expect(200);
    expect(removed.body.data.avatarUrl).toBeNull();
    await member.get(url).expect(404);
  });

  it('returns dashboard analytics scoped to the caller', async () => {
    await member.upload('post', '/documents', { buffer: fixtures.pdf, name: 'a.pdf' }, { title: 'Member doc' }).expect(201);
    const mine = await member.get('/dashboard/summary').expect(200);
    const docs = mine.body.data.documents;
    // Other suites may have published workspace-wide documents, so only owned counts are exact.
    expect(docs.owned).toBe(1);
    expect(docs.accessible).toBeGreaterThanOrEqual(1);
    expect(docs.uploadedLast30Days).toBeLessThanOrEqual(docs.accessible);
    expect(mine.body.data.people).toBeNull();
    expect(mine.body.data.uploadsByDay).toHaveLength(30);
    expect(mine.body.data.uploadsByDay.at(-1).count).toBeGreaterThanOrEqual(1);
    const total = mine.body.data.uploadsByDay.reduce((s: number, d: { count: number }) => s + d.count, 0);
    expect(total).toBe(docs.uploadedLast30Days);
    expect(mine.body.data.documentsByType.find((t: { kind: string }) => t.kind === 'pdf').count).toBeGreaterThanOrEqual(1);

    const all = await admin.get('/dashboard/summary').expect(200);
    expect(all.body.data.people.total).toBeGreaterThanOrEqual(2);
    expect(all.body.data.documents.accessible).toBeGreaterThanOrEqual(1);
  });

  it('filters activity by category and date range', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await admin.get(`/activity?category=auth&from=${today}&to=${today}&sortOrder=asc`).expect(200);
    expect(res.body.data.every((e: { action: string }) => e.action.startsWith('auth.'))).toBe(true);
    await admin.get('/activity?from=yesterday').expect(400);
  });

  it('reports health without authentication and hides internals on errors', async () => {
    const server = request(app.getHttpServer());
    const health = await server.get('/api/v1/health').expect(200);
    expect(health.body.data.checks).toEqual({ database: 'up', storage: 'up' });
    await server.get('/api/v1/health/live').expect(200);
    const missing = await server.get('/api/v1/nope').expect(404);
    expect(missing.body.error).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect(missing.headers['x-request-id']).toBeDefined();
    const big = await member.agent.post('/api/v1/auth/logout').set('x-csrf-token', member.csrf).set('content-type', 'application/json').send(`{"pad":"${'a'.repeat(200 * 1024)}"}`).expect(413);
    expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
