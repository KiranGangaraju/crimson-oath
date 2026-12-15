import type { NestExpressApplication } from '@nestjs/platform-express';
import { ADMIN, type Client, createApp, fixtures, provisionUser, signedIn } from './helpers';

describe('Documents and categories (integration)', () => {
  let app: NestExpressApplication;
  let admin: Client;
  let owner: Client;
  let other: Client;
  let otherId: string;

  beforeAll(async () => {
    ({ app } = await createApp());
    admin = await signedIn(app, ADMIN.email, ADMIN.password);
    owner = await provisionUser(app, admin, 'member', 'olive.owner@vellum.test');
    other = await provisionUser(app, admin, 'member', 'otto.other@vellum.test');
    otherId = (await other.get('/auth/me').expect(200)).body.data.id;
  });
  afterAll(async () => app.close());

  const upload = (client: Client, fields: Record<string, string | string[]> = {}, file = { buffer: fixtures.pdf, name: 'report.pdf' }) =>
    client.upload('post', '/documents', file, { title: 'Quarterly report', ...fields });

  it('uploads a valid document with metadata and stores a server-side name', async () => {
    const res = await upload(owner, { description: 'Q3 numbers', tags: ['Finance', 'q3'] }, { buffer: fixtures.pdf, name: '../../etc/passwd.pdf' }).expect(201);
    expect(res.body.data).toMatchObject({
      title: 'Quarterly report',
      originalName: 'passwd.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      size: fixtures.pdf.length,
      visibility: 'PRIVATE',
      tags: ['finance', 'q3'],
      canEdit: true,
    });
    expect(res.body.data.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(res.body.data).not.toHaveProperty('storageKey');
  });

  it('rejects spoofed, unsupported, macro-enabled and missing files', async () => {
    const spoofed = await upload(owner, {}, { buffer: fixtures.exe, name: 'invoice.pdf' }).expect(422);
    expect(spoofed.body.error.code).toBe('FILE_REJECTED');
    await upload(owner, {}, { buffer: fixtures.exe, name: 'tool.exe' }).expect(422);
    await upload(owner, {}, { buffer: Buffer.from('<svg onload=alert(1)>'), name: 'x.svg' }).expect(422);
    const macro = await upload(owner, {}, { buffer: fixtures.macroDocx, name: 'plan.docx' }).expect(422);
    expect(macro.body.error.message).toMatch(/Macro/);
    await upload(owner, {}, { buffer: fixtures.docx, name: 'plan.docx' }).expect(201);
    await owner.agent.post('/api/v1/documents').set('x-csrf-token', owner.csrf).field('title', 'No file').expect(400);
  });

  it('enforces the size limit while streaming the upload', async () => {
    const big = Buffer.alloc(25 * 1024 * 1024 + 1, 0x20);
    big.write('%PDF-1.4');
    const res = await upload(owner, {}, { buffer: big, name: 'huge.pdf' }).expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('validates metadata business rules', async () => {
    const noRecipients = await upload(owner, { visibility: 'SHARED' }).expect(400);
    expect(noRecipients.body.error.details[0].field).toBe('sharedWithIds');
    const past = await upload(owner, { reviewDate: '2020-01-01' }).expect(400);
    expect(past.body.error.details[0].field).toBe('reviewDate');
    await upload(owner, { categoryId: '00000000-0000-4000-8000-000000000000' }).expect(400);
    await upload(owner, { title: 'x' }).expect(400);
  });

  it('prevents IDOR: other members cannot see, edit or download private documents', async () => {
    const id = (await upload(owner, { title: 'Private plan' }).expect(201)).body.data.id as string;
    await other.get(`/documents/${id}`).expect(404);
    await other.get(`/documents/${id}/content`).expect(404);
    await other.patch(`/documents/${id}`, { title: 'Hacked' }).expect(404);
    await other.delete(`/documents/${id}`).expect(404);
    const list = await other.get('/documents?pageSize=100').expect(200);
    expect(list.body.data.find((d: { id: string }) => d.id === id)).toBeUndefined();
    await admin.get(`/documents/${id}`).expect(200);
  });

  it('shares with specific people who get read-only access', async () => {
    const id = (await upload(owner, { title: 'Shared brief', visibility: 'SHARED', sharedWithIds: otherId }).expect(201)).body.data.id as string;
    const seen = await other.get(`/documents/${id}`).expect(200);
    expect(seen.body.data.canEdit).toBe(false);
    expect(seen.body.data.sharedWith.map((u: { id: string }) => u.id)).toEqual([otherId]);
    await other.patch(`/documents/${id}`, { title: 'Edited' }).expect(403);
    await other.delete(`/documents/${id}`).expect(403);

    await owner.patch(`/documents/${id}`, { visibility: 'PRIVATE' }).expect(200);
    await other.get(`/documents/${id}`).expect(404);
    await owner.patch(`/documents/${id}`, { visibility: 'WORKSPACE' }).expect(200);
    await other.get(`/documents/${id}`).expect(200);
  });

  it('streams downloads with safe headers and counts them', async () => {
    const id = (await upload(owner, { title: 'Download me' }, { buffer: fixtures.pdf, name: 'naïve résumé.pdf' }).expect(201)).body.data.id as string;
    const res = await owner.get(`/documents/${id}/content`).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(Buffer.compare(res.body as Buffer, fixtures.pdf)).toBe(0);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toContain("attachment; filename=\"na_ve r_sum_.pdf\"; filename*=UTF-8''na%C3%AFve%20r%C3%A9sum%C3%A9.pdf");
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    const inline = await owner.get(`/documents/${id}/content?disposition=inline`).expect(200);
    expect(inline.headers['content-disposition']).toMatch(/^inline/);
    expect(inline.headers['content-security-policy']).toContain('frame-ancestors http://localhost:3000');

    expect((await owner.get(`/documents/${id}`).expect(200)).body.data.downloadCount).toBe(1);
    const history = await owner.get(`/documents/${id}/activity`).expect(200);
    expect(history.body.data.map((e: { action: string }) => e.action)).toEqual(expect.arrayContaining(['document.uploaded', 'document.downloaded']));
  });

  it('edits metadata, replaces the file and deletes', async () => {
    const id = (await upload(owner, { title: 'Draft' }).expect(201)).body.data.id as string;
    const edited = await owner.patch(`/documents/${id}`, { title: 'Final', tags: ['Legal'], reviewDate: '2099-01-01', description: '' }).expect(200);
    expect(edited.body.data).toMatchObject({ title: 'Final', tags: ['legal'], reviewDate: '2099-01-01', description: null });
    await owner.patch(`/documents/${id}`, { ownerId: otherId }).expect(400);

    const replaced = await owner.upload('put', `/documents/${id}/file`, { buffer: fixtures.png, name: 'scan.png' }).expect(200);
    expect(replaced.body.data).toMatchObject({ extension: 'png', mimeType: 'image/png', title: 'Final' });

    await owner.delete(`/documents/${id}`).expect(204);
    await owner.get(`/documents/${id}`).expect(404);
  });

  it('searches, filters, sorts and paginates documents', async () => {
    const res = await owner.get('/documents?scope=mine&kind=pdf&sortBy=title&sortOrder=asc&pageSize=2').expect(200);
    expect(res.body.meta.pageSize).toBe(2);
    const titles = res.body.data.map((d: { title: string }) => d.title);
    expect(titles).toEqual([...titles].sort((a: string, b: string) => a.localeCompare(b)));
    const byTag = await owner.get('/documents?search=finance').expect(200);
    expect(byTag.body.data.some((d: { tags: string[] }) => d.tags.includes('finance'))).toBe(true);
    await owner.get('/documents?kind=exe').expect(400);
  });

  it('manages categories with permission checks', async () => {
    await owner.post('/categories', { name: 'Secret', color: 'rose' }).expect(403);
    const created = await admin.post('/categories', { name: 'Research', color: 'teal', description: 'R&D' }).expect(201);
    const id = created.body.data.id as string;
    await admin.post('/categories', { name: 'research', color: 'teal' }).expect(409);
    await admin.put(`/categories/${id}`, { name: 'Research & Design', color: 'sky' }).expect(200);
    await admin.post('/categories', { name: 'Bad', color: 'neon' }).expect(400);

    const doc = (await upload(owner, { categoryId: id }).expect(201)).body.data.id as string;
    const filtered = await owner.get(`/documents?categoryId=${id}`).expect(200);
    expect(filtered.body.data.map((d: { id: string }) => d.id)).toContain(doc);
    await admin.delete(`/categories/${id}`).expect(204);
    expect((await owner.get(`/documents/${doc}`).expect(200)).body.data.category).toBeNull();
  });
});
