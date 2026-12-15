import type { NestExpressApplication } from '@nestjs/platform-express';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_DEFINITIONS } from '@vellum/shared';
import { ADMIN, type Client, createApp, provisionUser, signedIn } from './helpers';

describe('User management, roles and authorization (integration)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let manager: Client;
  let member: Client;
  let roles: { id: string; key: string; permissions: string[] }[];

  beforeAll(async () => {
    ({ app } = await createApp());
    admin = await signedIn(app, ADMIN.email, ADMIN.password);
    roles = (await admin.get('/roles').expect(200)).body.data;
    manager = await provisionUser(app, admin, 'manager', 'mona.manager@vellum.test');
    member = await provisionUser(app, admin, 'member', 'max.member@vellum.test');
  });
  afterAll(async () => app.close());

  const roleId = (key: string) => roles.find((r) => r.key === key)!.id;
  const userId = async (email: string) =>
    ((await admin.get(`/users?search=${encodeURIComponent(email)}`).expect(200)).body.data[0] as { id: string }).id;

  it('enforces permissions on every user-management endpoint', async () => {
    await member.get('/users').expect(403);
    await member.post('/users', { email: 'x@vellum.test', firstName: 'X', lastName: 'Y', roleId: roleId('member') }).expect(403);
    await member.get('/roles').expect(403);
    await manager.get('/users').expect(200);
    await manager.post('/users', { email: 'x@vellum.test', firstName: 'X', lastName: 'Y', roleId: roleId('member') }).expect(403);
  });

  it('searches, filters, sorts and paginates users', async () => {
    const page = await admin.get('/users?pageSize=2&page=1&sortBy=email&sortOrder=asc').expect(200);
    const { total } = page.body.meta as { total: number };
    expect(total).toBeGreaterThanOrEqual(3);
    expect(page.body.meta).toEqual({ page: 1, pageSize: 2, total, totalPages: Math.ceil(total / 2) });
    const emails = page.body.data.map((u: { email: string }) => u.email);
    expect(emails).toEqual([...emails].sort());

    const filtered = await admin.get(`/users?roleId=${roleId('member')}`).expect(200);
    expect(filtered.body.data.length).toBeGreaterThanOrEqual(1);
    expect(filtered.body.data.every((x: { role: { key: string } }) => x.role.key === 'member')).toBe(true);
    const searched = await admin.get('/users?search=mona').expect(200);
    expect(searched.body.data[0].email).toBe('mona.manager@vellum.test');
    await admin.get('/users?pageSize=1000').expect(400);
    await admin.get('/users?sortBy=passwordHash').expect(400);
  });

  it('prevents duplicate emails and validates input', async () => {
    const dup = await admin.post('/users', { email: 'MAX.member@vellum.test', firstName: 'Max', lastName: 'Two', roleId: roleId('member') }).expect(409);
    expect(dup.body.error.details[0].field).toBe('email');
    const bad = await admin.post('/users', { email: 'not-an-email', firstName: '', lastName: 'Y', roleId: 'nope' }).expect(400);
    const fields = bad.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'firstName', 'roleId']));
  });

  it('blocks privilege escalation and protects the last administrator', async () => {
    const memberId = await userId('max.member@vellum.test');
    // A role editor cannot grant permissions beyond their own.
    const elevated = await admin.post('/roles', { name: 'Auditor', permissions: ['activity.read', 'users.read', 'roles.read', 'roles.manage', 'users.update'] }).expect(201);
    const auditor = await provisionUser(app, admin, elevated.body.data.key, 'ava.auditor@vellum.test');
    await auditor.patch(`/users/${memberId}`, { roleId: roleId('admin') }).expect(403);
    await auditor.post('/roles', { name: 'Sneaky', permissions: ['users.delete'] }).expect(403);

    const adminId = await userId(ADMIN.email);
    const self = await admin.post(`/users/${adminId}/deactivate`).expect(422);
    expect(self.body.error.code).toBe('BUSINESS_RULE');
    await admin.delete(`/users/${adminId}`).expect(422);
    await admin.patch(`/users/${adminId}`, { email: 'new@vellum.test' }).expect(400);
  });

  it('deactivates and reactivates a user, revoking their sessions', async () => {
    const memberId = await userId('max.member@vellum.test');
    const deactivated = await admin.post(`/users/${memberId}/deactivate`).expect(200);
    expect(deactivated.body.data.status).toBe('DEACTIVATED');
    await member.get('/auth/me').expect(401);

    const anon = await signedIn(app, ADMIN.email, ADMIN.password);
    const login = await anon.post('/auth/login', { email: 'max.member@vellum.test', password: 'Sturdy-Lantern-Path-77' }).expect(403);
    expect(login.body.error.code).toBe('ACCOUNT_DEACTIVATED');

    await admin.post(`/users/${memberId}/activate`).expect(200);
    member = await signedIn(app, 'max.member@vellum.test', 'Sturdy-Lantern-Path-77');
    await member.get('/auth/me').expect(200);
  });

  it('updates a user and records activity', async () => {
    const memberId = await userId('max.member@vellum.test');
    const updated = await admin.patch(`/users/${memberId}`, { jobTitle: 'Analyst', department: 'Finance', lastName: 'Member-Smith' }).expect(200);
    expect(updated.body.data).toMatchObject({ jobTitle: 'Analyst', department: 'Finance', lastName: 'Member-Smith' });
    const detail = await admin.get(`/users/${memberId}`).expect(200);
    expect(detail.body.data.documentCount).toBe(0);
    await admin.get('/users/00000000-0000-4000-8000-000000000000').expect(404);
    await admin.get('/users/not-a-uuid').expect(404);

    const activity = await admin.get(`/activity?entityId=${memberId}&action=user.updated`).expect(200);
    expect(activity.body.data.length).toBeGreaterThan(0);
  });

  it('manages custom roles and protects built-in ones', async () => {
    const created = await admin.post('/roles', { name: 'Reviewer', description: 'Reads documents', permissions: ['documents.read', 'dashboard.read'] }).expect(201);
    const id = created.body.data.id as string;
    await admin.post('/roles', { name: 'reviewer', permissions: ['documents.read'] }).expect(409);
    const replaced = await admin.put(`/roles/${id}/permissions`, { permissions: ['documents.read'] }).expect(200);
    expect(replaced.body.data.permissions).toEqual(['documents.read']);
    await admin.patch(`/roles/${id}`, { name: 'Senior Reviewer' }).expect(200);
    await admin.put(`/roles/${roleId('member')}/permissions`, { permissions: ['documents.read', 'documents.create', 'dashboard.read'] }).expect(200);
    await admin.delete(`/roles/${roleId('member')}`).expect(422);
    await admin.put(`/roles/${roleId('manager')}/permissions`, { permissions: ['not.a.permission'] }).expect(400);
    await admin.delete(`/roles/${id}`).expect(204);
    await admin.get(`/roles/${id}`).expect(404);
    const permissions = await admin.get('/permissions').expect(200);
    expect(permissions.body.data).toHaveLength(PERMISSION_DEFINITIONS.length);
    // Restore the built-in member role so later suites see the seeded permissions.
    await admin.put(`/roles/${roleId('member')}/permissions`, { permissions: [...DEFAULT_ROLE_PERMISSIONS.member] }).expect(200);
  });

  it('invites, resends and deletes users', async () => {
    const invited = await admin.post('/users', { email: 'ivy@vellum.test', firstName: 'Ivy', lastName: 'Invite', roleId: roleId('member') }).expect(201);
    expect(invited.body.data.status).toBe('PENDING');
    await admin.post(`/users/${invited.body.data.id}/resend-invitation`).expect(202);
    await admin.post(`/users/${invited.body.data.id}/activate`).expect(422);
    await admin.delete(`/users/${invited.body.data.id}`).expect(204);
    await admin.get(`/users/${invited.body.data.id}`).expect(404);
  });

  it('lets members see only their own activity', async () => {
    const own = await member.get('/activity?pageSize=100').expect(200);
    const me = (await member.get('/auth/me').expect(200)).body.data.id;
    expect(own.body.data.every((e: { actor: { id: string } | null }) => e.actor?.id === me)).toBe(true);
    const all = await admin.get('/activity?pageSize=100').expect(200);
    expect(all.body.meta.total).toBeGreaterThan(own.body.meta.total);
  });
});
