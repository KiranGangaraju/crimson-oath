import type { webcrypto } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { EncryptedPayload, HandshakeResponse } from '@vellum/shared';
import { ADMIN, Client, createApp } from './helpers';

type CryptoKey = webcrypto.CryptoKey;
const { subtle } = globalThis.crypto;
const b64 = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString('base64url');
const unb64 = (value: string) => new Uint8Array(Buffer.from(value, 'base64url'));

/** Mirrors the browser: WebCrypto ECDH P-256 → HKDF-SHA256 → non-extractable AES-256-GCM key. */
async function handshake(client: Client): Promise<{ key: CryptoKey; token: string }> {
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const publicKey = b64(await subtle.exportKey('raw', pair.publicKey));
  const res = await client.agent.post('/api/v1/secure/handshake').send({ publicKey }).expect(200);
  const body = (res.body as { data: HandshakeResponse }).data;
  const serverKey = await subtle.importKey('raw', unb64(body.publicKey), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await subtle.deriveBits({ name: 'ECDH', public: serverKey }, pair.privateKey, 256);
  const hkdf = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: unb64(body.salt), info: new TextEncoder().encode('vellum-payload-v1') },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  return { key, token: body.keyToken };
}

async function seal(key: CryptoKey, value: unknown, aad: string): Promise<EncryptedPayload> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(aad) }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { v: 1, iv: b64(iv), ct: b64(ct) };
}

async function open<T>(key: CryptoKey, payload: EncryptedPayload, aad: string): Promise<T> {
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(payload.iv), additionalData: new TextEncoder().encode(aad) }, key, unb64(payload.ct));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

describe('Encrypted payload channel (integration)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    ({ app } = await createApp());
  });
  afterAll(async () => app.close());

  it('signs in with an encrypted body and returns sealed responses', async () => {
    const client = await new Client(app).init();
    const { key, token } = await handshake(client);

    const body = await seal(key, { email: ADMIN.email, password: ADMIN.password }, 'POST /api/v1/auth/login request');
    const login = await client.agent.post('/api/v1/auth/login').set('x-csrf-token', client.csrf).set('x-enc-key', token).send(body).expect(200);
    expect(login.headers['x-enc']).toBe('1');
    expect(JSON.stringify(login.body)).not.toContain(ADMIN.email);
    const opened = await open<{ data: { email: string } }>(key, login.body as EncryptedPayload, 'POST /api/v1/auth/login response');
    expect(opened.data.email).toBe(ADMIN.email);

    const query = await seal(key, { page: 1, pageSize: 5, search: 'root' }, 'GET /api/v1/users query');
    const users = await client.agent.get(`/api/v1/users?_e=${query.iv}.${query.ct}`).set('x-enc-key', token).expect(200);
    const list = await open<{ data: { email: string }[]; meta: { pageSize: number } }>(key, users.body as EncryptedPayload, 'GET /api/v1/users response');
    expect(list.meta.pageSize).toBe(5);
    expect(list.data.map((u) => u.email)).toContain(ADMIN.email);
  });

  it('rejects ciphertext replayed against a different endpoint', async () => {
    const client = await new Client(app).init();
    const { key, token } = await handshake(client);
    const body = await seal(key, { email: ADMIN.email }, 'POST /api/v1/auth/forgot-password request');
    const res = await client.agent.post('/api/v1/auth/login').set('x-csrf-token', client.csrf).set('x-enc-key', token).send(body).expect(400);
    const error = await open<{ error: { code: string } }>(key, res.body as EncryptedPayload, 'POST /api/v1/auth/login response');
    expect(error.error.code).toBe('ENCRYPTION_KEY_INVALID');
  });

  it('refuses plaintext JSON once a key is presented, and forged key tokens', async () => {
    const client = await new Client(app).init();
    const { token } = await handshake(client);
    await client.agent.post('/api/v1/auth/login').set('x-csrf-token', client.csrf).set('x-enc-key', token).send({ email: 'a@b.c', password: 'x' }).expect(400);
    const forged = await client.agent.get('/api/v1/auth/me').set('x-enc-key', `${token.slice(0, -4)}AAAA`).expect(400);
    expect((forged.body as { error: { code: string } }).error.code).toBe('ENCRYPTION_KEY_INVALID');
  });

  it('keeps plain JSON working for clients that do not opt in (Swagger, curl)', async () => {
    const client = await new Client(app).init();
    const res = await client.post('/auth/login', ADMIN).expect(200);
    expect(res.headers['x-enc']).toBeUndefined();
    expect((res.body as { data: { email: string } }).data.email).toBe(ADMIN.email);
  });
});
