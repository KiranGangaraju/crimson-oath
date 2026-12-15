import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';

export const ADMIN = { email: 'root@vellum.test', password: 'Test-Harbor-Ledger-42' };
export const STRONG_PASSWORD = 'Sturdy-Lantern-Path-77';

export async function createApp(): Promise<{ app: NestExpressApplication; prisma: PrismaService }> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false, logger: ['error'] });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** A browser-like client: keeps cookies and sends the CSRF header on unsafe requests. */
export class Client {
  readonly agent: TestAgent;
  csrf = '';

  constructor(app: NestExpressApplication) {
    this.agent = request.agent(app.getHttpServer());
  }

  async init(): Promise<this> {
    const res = await this.agent.get('/api/v1/auth/csrf').expect(200);
    this.csrf = (res.body as { data: { csrfToken: string } }).data.csrfToken;
    return this;
  }

  get(path: string) {
    return this.agent.get(`/api/v1${path}`);
  }
  post(path: string, body?: object) {
    return this.agent.post(`/api/v1${path}`).set('x-csrf-token', this.csrf).send(body);
  }
  patch(path: string, body: object) {
    return this.agent.patch(`/api/v1${path}`).set('x-csrf-token', this.csrf).send(body);
  }
  put(path: string, body: object) {
    return this.agent.put(`/api/v1${path}`).set('x-csrf-token', this.csrf).send(body);
  }
  delete(path: string) {
    return this.agent.delete(`/api/v1${path}`).set('x-csrf-token', this.csrf);
  }
  upload(method: 'post' | 'put', path: string, file: { buffer: Buffer; name: string }, fields: Record<string, string | string[]> = {}) {
    let req = this.agent[method](`/api/v1${path}`).set('x-csrf-token', this.csrf);
    for (const [key, value] of Object.entries(fields)) {
      for (const v of Array.isArray(value) ? value : [value]) req = req.field(key, v);
    }
    return req.attach('file', file.buffer, file.name);
  }

  async login(email: string, password: string): Promise<this> {
    await this.post('/auth/login', { email, password }).expect(200);
    return this;
  }
}

export async function signedIn(app: NestExpressApplication, email: string, password: string): Promise<Client> {
  return (await new Client(app).init()).login(email, password);
}

/** Returns the most recent emailed token for a recipient from the development outbox. */
export async function tokenFromOutbox(to: string, subjectIncludes?: string): Promise<string> {
  const dir = join(resolve(process.env.STORAGE_DIR ?? './storage-test'), 'outbox');
  const files = (await readdir(dir)).sort().reverse();
  for (const file of files) {
    const mail = JSON.parse(await readFile(join(dir, file), 'utf8')) as { to: string; subject: string; text: string };
    if (mail.to === to && (!subjectIncludes || mail.subject.includes(subjectIncludes))) {
      const match = /#token=([A-Za-z0-9_-]+)/.exec(mail.text);
      if (match?.[1]) return match[1];
    }
  }
  throw new Error(`No email with a token found for ${to}`);
}

/** Creates an active, verified user with the given role through the real invitation flow. */
export async function provisionUser(
  app: NestExpressApplication,
  admin: Client,
  roleKey: string,
  email: string,
): Promise<Client> {
  const roles = await admin.get('/roles').expect(200);
  const role = (roles.body as { data: { id: string; key: string }[] }).data.find((r) => r.key === roleKey)!;
  await admin.post('/users', { email, firstName: 'Test', lastName: roleKey, roleId: role.id }).expect(201);
  const token = await tokenFromOutbox(email, 'invited');
  const anon = await new Client(app).init();
  await anon.post('/auth/reset-password', { token, password: STRONG_PASSWORD }).expect(200);
  return signedIn(app, email, STRONG_PASSWORD);
}

export const fixtures = {
  pdf: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
  png: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
  exe: Buffer.from('MZ\x90\x00\x03\x00\x00\x00binary-payload', 'latin1'),
  docx: Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('....[Content_Types].xml....word/document.xml....PK\x01\x02[Content_Types].xml word/document.xml', 'latin1'),
  ]),
  macroDocx: Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from('[Content_Types].xml word/document.xml word/vbaProject.bin', 'latin1'),
  ]),
};
