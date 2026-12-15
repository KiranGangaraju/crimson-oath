import type { NestExpressApplication } from '@nestjs/platform-express';
import { ApiRequestLogger } from '../src/api-logs/api-request-logger.service';
import type { PrismaService } from '../src/database/prisma.service';
import { ADMIN, Client, createApp, provisionUser, signedIn } from './helpers';

describe('API & audit logs (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: Client;
  let manager: Client;
  let member: Client;
  const flush = () => app.get(ApiRequestLogger).flush();

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    admin = await signedIn(app, ADMIN.email, ADMIN.password);
    manager = await provisionUser(app, admin, 'manager', 'mina.logs-manager@vellum.test');
    member = await provisionUser(app, admin, 'member', 'milo.logs-member@vellum.test');
  });
  afterAll(async () => app.close());

  it('records request metadata without bodies or query values', async () => {
    await admin.get('/documents?search=needle-in-query&pageSize=5').expect(200);
    await admin.get('/documents/00000000-0000-4000-8000-000000000000').expect(404);
    const anon = await new Client(app).init();
    await anon.post('/auth/login', { email: ADMIN.email, password: 'Wrong-password-body-99' }).expect(401);
    await flush();

    const rows = await prisma.apiRequestLog.findMany({ where: { path: { startsWith: '/api/v1/' } }, orderBy: { createdAt: 'asc' } });
    const list = rows.find((r) => r.method === 'GET' && r.path === '/api/v1/documents');
    expect(list).toMatchObject({ status: 200, encrypted: false, route: '/api/v1/documents' });
    expect(list!.userId).toEqual(expect.any(String));
    expect(list!.requestId).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    expect(list!.durationMs).toBeGreaterThan(0);
    const missing = rows.find((r) => r.path === '/api/v1/documents/00000000-0000-4000-8000-000000000000');
    expect(missing).toMatchObject({ status: 404, route: '/api/v1/documents/:id' });

    const serialized = JSON.stringify(rows);
    expect(serialized).not.toContain('needle-in-query');
    expect(serialized).not.toContain('Wrong-password-body-99');
    expect(rows.every((r) => !r.path.includes('?'))).toBe(true);
  });

  it('does not log reads of the logs, health checks or preflights', async () => {
    await admin.get('/logs/requests').expect(200);
    await admin.agent.get('/api/v1/health').expect((res) => expect(res.status).toBeLessThan(500));
    await admin.agent.options('/api/v1/documents');
    await flush();
    const noisy = await prisma.apiRequestLog.count({
      where: { OR: [{ method: 'GET', path: { startsWith: '/api/v1/logs' } }, { path: { startsWith: '/api/v1/health' } }, { method: 'OPTIONS' }] },
    });
    expect(noisy).toBe(0);
  });

  it('lists with filters, sorting and a user reference', async () => {
    const res = await admin.get('/logs/requests?method=GET&search=/documents&pageSize=50').expect(200);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 50 });
    expect(res.body.data.length).toBeGreaterThan(0);
    for (const e of res.body.data) {
      expect(e.method).toBe('GET');
      expect(e.path).toContain('/documents');
    }
    expect(res.body.data[0].user).toMatchObject({ email: ADMIN.email });

    const errors = await admin.get('/logs/requests?statusClass=4xx').expect(200);
    expect(errors.body.data.length).toBeGreaterThan(0);
    expect(errors.body.data.every((e: { status: number }) => e.status >= 400 && e.status < 500)).toBe(true);

    const exact = await admin.get('/logs/requests?status=404').expect(200);
    expect(exact.body.data.every((e: { status: number }) => e.status === 404)).toBe(true);

    const future = await admin.get(`/logs/requests?from=${encodeURIComponent(new Date(Date.now() + 3_600_000).toISOString())}`).expect(200);
    expect(future.body.meta.total).toBe(0);
    await admin.get('/logs/requests?encrypted=false&minDurationMs=0&sortBy=durationMs&sortOrder=desc').expect(200);
    await admin.get('/logs/requests?statusClass=6xx').expect(400);
    await admin.get('/logs/requests?sortBy=path').expect(400);

    const id = errors.body.data[0].id as string;
    const one = await admin.get(`/logs/requests/${id}`).expect(200);
    expect(one.body.data.id).toBe(id);
    await admin.get('/logs/requests/not-a-uuid').expect(404);
  });

  it('aggregates stats with zero-filled series', async () => {
    const res = await admin.get('/logs/requests/stats?range=7d').expect(200);
    const stats = res.body.data;
    expect(stats).toMatchObject({ range: '7d', bucket: 'day' });
    expect(stats.total).toBeGreaterThan(0);
    expect(stats.series).toHaveLength(7);
    expect(stats.series.reduce((s: number, p: { total: number }) => s + p.total, 0)).toBe(stats.total);
    expect(stats.byStatusClass.map((c: { statusClass: string }) => c.statusClass)).toEqual(['2xx', '3xx', '4xx', '5xx']);
    expect(stats.latency).toEqual({ p50: expect.any(Number), p95: expect.any(Number), p99: expect.any(Number) });
    expect(stats.latency.p95).toBeGreaterThanOrEqual(stats.latency.p50);
    expect(stats.clientErrorRate).toBeGreaterThan(0);
    expect(stats.topRoutes.length).toBeLessThanOrEqual(8);
    expect(stats.byMethod.find((m: { method: string }) => m.method === 'GET').count).toBeGreaterThan(0);

    const day = await admin.get('/logs/requests/stats').expect(200);
    expect(day.body.data.series).toHaveLength(24);
    await admin.get('/logs/requests/stats?range=1y').expect(400);
  });

  it('restricts access by permission', async () => {
    await member.get('/logs/requests').expect(403);
    await member.get('/logs/requests/stats').expect(403);
    await member.get('/logs/settings').expect(403);
    await member.get('/logs/audit/export').expect(403);

    // Managers can read but not manage.
    await manager.get('/logs/requests').expect(200);
    await manager.get('/logs/settings').expect(200);
    await manager.put('/logs/settings', { retentionDays: 10 }).expect(403);
    await manager.delete(`/logs/requests?before=${encodeURIComponent(new Date().toISOString())}`).expect(403);
    const id = (await manager.get('/logs/requests').expect(200)).body.data[0].id as string;
    await manager.delete(`/logs/requests/${id}`).expect(403);
  });

  it('updates retention settings and records it', async () => {
    expect((await admin.get('/logs/settings').expect(200)).body.data).toEqual({ retentionDays: 30 });
    await admin.put('/logs/settings', { retentionDays: 0 }).expect(400);
    await admin.put('/logs/settings', { retentionDays: 366 }).expect(400);
    await admin.put('/logs/settings', { retentionDays: '7' }).expect(400);
    expect((await admin.put('/logs/settings', { retentionDays: 45 }).expect(200)).body.data).toEqual({ retentionDays: 45 });
    expect((await admin.get('/logs/settings').expect(200)).body.data).toEqual({ retentionDays: 45 });
    const audit = await prisma.activityLog.findFirst({ where: { action: 'logs.settings_updated' }, orderBy: { createdAt: 'desc' } });
    expect(audit?.metadata).toMatchObject({ retentionDays: 45, previousRetentionDays: 30 });
    await admin.put('/logs/settings', { retentionDays: 30 }).expect(200);

    await flush();
    const put = await prisma.apiRequestLog.findFirst({ where: { method: 'PUT', path: '/api/v1/logs/settings' } });
    expect(put?.route).toBe('/api/v1/logs/settings');
  });

  it('deletes single entries and purges older entries', async () => {
    const id = (await admin.get('/logs/requests').expect(200)).body.data[0].id as string;
    await admin.delete(`/logs/requests/${id}`).expect(204);
    await admin.get(`/logs/requests/${id}`).expect(404);
    await admin.delete(`/logs/requests/${id}`).expect(404);

    await admin.delete(`/logs/requests?before=${encodeURIComponent(new Date(Date.now() + 86_400_000).toISOString())}`).expect(422);
    await admin.delete('/logs/requests?before=yesterday').expect(400);
    await admin.delete('/logs/requests').expect(400);

    await flush();
    const before = await prisma.apiRequestLog.count();
    expect(before).toBeGreaterThan(0);
    const res = await admin.delete(`/logs/requests?before=${encodeURIComponent(new Date().toISOString())}`).expect(200);
    expect(res.body.data.deleted).toBeGreaterThanOrEqual(before);
    const audit = await prisma.activityLog.findFirst({ where: { action: 'logs.purged' }, orderBy: { createdAt: 'desc' } });
    expect(audit?.metadata).toMatchObject({ deleted: res.body.data.deleted });
  });

  it('exports the audit trail as escaped CSV', async () => {
    await prisma.activityLog.create({
      data: { action: 'document.uploaded', entityType: 'document', entityLabel: '=HYPERLINK("http://evil.test","click")', metadata: { note: 'a,b' } },
    });
    const res = await admin.get('/logs/audit/export?category=document').expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="audit-trail-\d{4}-\d{2}-\d{2}\.csv"/);
    const text = res.text;
    const [header] = text.split('\r\n');
    expect(header).toBe('Time (UTC),Action,Actor,Actor email,Entity type,Entity,Entity ID,IP address,Details');
    expect(text).toContain(`"'=HYPERLINK(""http://evil.test"",""click"")"`);
    expect(text).not.toMatch(/(^|,)=HYPERLINK/m);
    expect(text).toContain('"{""note"":""a,b""}"');
    expect(text.split('\r\n').slice(1, -1).every((line) => line.includes('document.'))).toBe(true);

    await manager.get('/logs/audit/export?from=2020-01-01&to=2020-01-02').expect(200);
    await admin.get('/logs/audit/export?from=yesterday').expect(400);
  });
});
