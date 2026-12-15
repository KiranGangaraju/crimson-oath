import type { NestExpressApplication } from '@nestjs/platform-express';
import { Client, STRONG_PASSWORD, createApp, signedIn, tokenFromOutbox } from './helpers';
import type { PrismaService } from '../src/database/prisma.service';

describe('Authentication (integration)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const email = 'ada@vellum.test';

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
  });
  afterAll(async () => app.close());

  const register = (client: Client, overrides: object = {}) =>
    client.post('/auth/register', {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email,
      password: STRONG_PASSWORD,
      acceptTerms: true,
      ...overrides,
    });

  it('rejects state-changing requests without a CSRF token', async () => {
    const client = new Client(app);
    const res = await client.agent.post('/api/v1/auth/login').send({ email, password: 'x' }).expect(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('validates registration input and rejects unknown fields (mass assignment)', async () => {
    const client = await new Client(app).init();
    const weak = await register(client, { password: 'short' }).expect(400);
    expect(weak.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'password' })]));
    const extra = await register(client, { roleId: '00000000-0000-4000-8000-000000000000' }).expect(400);
    expect(extra.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('registers, blocks login until verified, then verifies via single-use token', async () => {
    const client = await new Client(app).init();
    const first = await register(client).expect(202);
    const firstToken = await tokenFromOutbox(email, 'Confirm');
    const duplicate = await register(client).expect(202);
    expect(duplicate.body).toEqual(first.body);
    // Signing up again before confirming re-sends a fresh verification link.
    expect(await tokenFromOutbox(email, 'Confirm')).not.toBe(firstToken);

    const blocked = await client.post('/auth/login', { email, password: STRONG_PASSWORD }).expect(403);
    expect(blocked.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const token = await tokenFromOutbox(email, 'Confirm');
    await client.post('/auth/verify-email', { token }).expect(200);
    const reused = await client.post('/auth/verify-email', { token }).expect(400);
    expect(reused.body.error.code).toBe('INVALID_TOKEN');
  });

  it('signs in with HttpOnly cookies and exposes the current user', async () => {
    const client = await new Client(app).init();
    const login = await client.post('/auth/login', { email: 'ADA@vellum.test ', password: STRONG_PASSWORD }).expect(200);
    const cookies = ([] as string[]).concat(login.headers['set-cookie'] ?? []);
    expect(cookies.find((c) => c.startsWith('vellum_at='))).toMatch(/HttpOnly/i);
    expect(cookies.find((c) => c.startsWith('vellum_rt='))).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookies.find((c) => c.startsWith('vellum_rt='))).toMatch(/SameSite=Strict/i);
    expect(login.body.data.passwordHash).toBeUndefined();

    const me = await client.get('/auth/me').expect(200);
    expect(me.body.data.email).toBe(email);
    expect(me.body.data.permissions).toContain('documents.create');
    expect(me.body.data.permissions).not.toContain('users.read');
  });

  it('rejects wrong passwords generically and locks the account after repeated failures', async () => {
    const client = await new Client(app).init();
    const unknown = await client.post('/auth/login', { email: 'nobody@vellum.test', password: 'whatever' }).expect(401);
    const wrong = await client.post('/auth/login', { email, password: 'Wrong-Password-1' }).expect(401);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);

    for (let i = 0; i < 4; i++) await client.post('/auth/login', { email, password: 'Wrong-Password-1' }).expect(401);
    const locked = await client.post('/auth/login', { email, password: STRONG_PASSWORD }).expect(429);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
    await prisma.user.update({ where: { email }, data: { lockedUntil: null, failedLoginCount: 0 } });
  });

  it('rotates refresh tokens and revokes the session when a rotated token is replayed', async () => {
    const client = await signedIn(app, email, STRONG_PASSWORD);
    const original = await prisma.session.findFirstOrThrow({ where: { user: { email }, revokedAt: null }, orderBy: { createdAt: 'desc' } });

    const first = await client.post('/auth/refresh').expect(200);
    const oldToken = refreshCookie(first.headers['set-cookie']);
    const rotated = await prisma.session.findUniqueOrThrow({ where: { id: original.id } });
    expect(rotated.tokenHash).not.toBe(original.tokenHash);
    expect(rotated.previousTokenHash).toBe(original.tokenHash);
    await client.post('/auth/refresh').expect(200);

    // Replaying a just-rotated token is treated as a benign concurrent refresh.
    const attacker = await new Client(app).init();
    const race = await attacker.agent
      .post('/api/v1/auth/refresh')
      .set('x-csrf-token', attacker.csrf)
      .set('Cookie', `vellum_rt=${oldToken}; vellum_csrf=${attacker.csrf}`)
      .expect(409);
    expect(race.body.error.code).toBe('REFRESH_RACE');

    // After the grace window the same replay is treated as theft and the session is revoked.
    await prisma.session.update({ where: { id: original.id }, data: { rotatedAt: new Date(Date.now() - 60_000) } });
    await attacker.agent
      .post('/api/v1/auth/refresh')
      .set('x-csrf-token', attacker.csrf)
      .set('Cookie', `vellum_rt=${oldToken}; vellum_csrf=${attacker.csrf}`)
      .expect(401);
    expect((await prisma.session.findUniqueOrThrow({ where: { id: original.id } })).revokedAt).not.toBeNull();
    await client.get('/auth/me').expect(401);
  });

  it('resets a forgotten password, revoking existing sessions', async () => {
    const session = await signedIn(app, email, STRONG_PASSWORD);
    const anon = await new Client(app).init();
    const known = await anon.post('/auth/forgot-password', { email }).expect(202);
    const unknown = await anon.post('/auth/forgot-password', { email: 'ghost@vellum.test' }).expect(202);
    expect(known.body).toEqual(unknown.body);

    const token = await tokenFromOutbox(email, 'Reset');
    const inspect = await anon.post('/auth/reset-password/inspect', { token }).expect(200);
    expect(inspect.body.data.purpose).toBe('reset');
    await anon.post('/auth/reset-password', { token, password: 'Weak' }).expect(400);
    await anon.post('/auth/reset-password', { token, password: 'Brand-New-Harbor-99' }).expect(200);
    await anon.post('/auth/reset-password', { token, password: 'Brand-New-Harbor-99' }).expect(400);

    await session.get('/auth/me').expect(401);
    await signedIn(app, email, 'Brand-New-Harbor-99');
  });

  it('changes password with verification of the current one and signs out other sessions', async () => {
    const a = await signedIn(app, email, 'Brand-New-Harbor-99');
    const b = await signedIn(app, email, 'Brand-New-Harbor-99');
    const wrong = await a.post('/auth/change-password', { currentPassword: 'nope', newPassword: STRONG_PASSWORD }).expect(400);
    expect(wrong.body.error.details[0].field).toBe('currentPassword');

    const sessions = await a.get('/auth/sessions').expect(200);
    expect(sessions.body.data.filter((s: { current: boolean }) => s.current)).toHaveLength(1);

    await a.post('/auth/change-password', { currentPassword: 'Brand-New-Harbor-99', newPassword: STRONG_PASSWORD }).expect(200);
    await a.get('/auth/me').expect(200);
    await b.get('/auth/me').expect(401);
  });

  it('logs out and invalidates the session immediately', async () => {
    const client = await signedIn(app, email, STRONG_PASSWORD);
    await client.post('/auth/logout').expect(204);
    await client.get('/auth/me').expect(401);
  });
});

function refreshCookie(header: string | string[] | undefined): string {
  const cookie = ([] as string[]).concat(header ?? []).find((c) => c.startsWith('vellum_rt='));
  if (!cookie) throw new Error('refresh cookie not set');
  return cookie.split(';')[0].slice('vellum_rt='.length);
}
