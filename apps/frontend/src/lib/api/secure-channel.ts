import { ENCRYPTION, ERROR_CODES, type EncryptedPayload, type HandshakeResponse } from '@vellum/shared';
import { env } from '@/config/env';

/**
 * Application-layer payload encryption on top of TLS.
 *
 * The browser generates an ephemeral ECDH P-256 key pair, agrees a shared secret with the API and derives an
 * AES-256-GCM key through HKDF. Every key is created non-extractable, so page scripts can use it but never read
 * it. JSON bodies, query strings and JSON responses then travel as ciphertext bound to their method and path.
 */
interface Channel {
  key: CryptoKey;
  token: string;
  expiresAt: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
let channel: Promise<Channel | null> | null = null;

function toB64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encryptionEnabled(): boolean {
  return env.payloadEncryption && typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined';
}

async function handshake(): Promise<Channel | null> {
  const { subtle } = crypto;
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const response = await fetch(`${env.apiUrl}${ENCRYPTION.handshakePath}`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ publicKey: toB64(await subtle.exportKey('raw', pair.publicKey)) }),
  });
  // The API has encryption switched off: fall back to plain JSON over TLS.
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Secure channel handshake failed (${response.status})`);
  const body = (await response.json()) as { data: HandshakeResponse };
  const serverKey = await subtle.importKey('raw', fromB64(body.data.publicKey), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = await subtle.deriveBits({ name: 'ECDH', public: serverKey }, pair.privateKey, 256);
  const hkdf = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: fromB64(body.data.salt), info: encoder.encode(ENCRYPTION.hkdfInfo) },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  return { key, token: body.data.keyToken, expiresAt: Date.parse(body.data.expiresAt) };
}

/** One handshake per tab, renewed a minute before the server-side key token expires. */
export async function getChannel(force = false): Promise<Channel | null> {
  if (!encryptionEnabled()) return null;
  if (force) channel = null;
  const pending = (channel ??= handshake().catch((error: unknown) => {
    channel = null;
    throw error;
  }));
  const current = await pending;
  if (current && current.expiresAt - 60_000 < Date.now()) return getChannel(true);
  return current;
}

const aad = (method: string, pathname: string, direction: 'request' | 'query' | 'response') =>
  encoder.encode(`${method.toUpperCase()} ${pathname} ${direction}`);

async function seal(key: CryptoKey, value: unknown, additionalData: Uint8Array<ArrayBuffer>): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, encoder.encode(JSON.stringify(value)));
  return { v: ENCRYPTION.version, iv: toB64(iv), ct: toB64(ct) };
}

/** Replaces a sealed JSON response with an equivalent plaintext Response; other responses pass through. */
export async function openResponse(response: Response, key: CryptoKey, method: string, pathname: string): Promise<Response> {
  if (response.headers.get(ENCRYPTION.flagHeader) !== String(ENCRYPTION.version)) return response;
  const payload = (await response.json()) as EncryptedPayload;
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(payload.iv), additionalData: aad(method, pathname, 'response') },
    key,
    fromB64(payload.ct),
  );
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  return new Response(decoder.decode(plain), { status: response.status, statusText: response.statusText, headers });
}

async function isKeyRejected(response: Response): Promise<boolean> {
  if (response.status !== 400) return false;
  const body = (await response.clone().json().catch(() => null)) as { error?: { code?: string } } | null;
  return body?.error?.code === ERROR_CODES.ENCRYPTION_KEY_INVALID;
}

/** Applies the channel to a request: header for the key token, sealed query and sealed JSON body. */
export async function sealRequest(
  url: string,
  init: RequestInit,
  current: Channel,
): Promise<{ url: string; init: RequestInit; method: string; pathname: string }> {
  const target = new URL(url);
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  headers.set(ENCRYPTION.keyHeader, current.token);

  if (target.search) {
    const sealed = await seal(current.key, Object.fromEntries(target.searchParams), aad(method, target.pathname, 'query'));
    target.search = `?${ENCRYPTION.queryParam}=${sealed.iv}.${sealed.ct}`;
  }
  let body = init.body;
  if (typeof body === 'string' && headers.get('content-type')?.includes('application/json')) {
    body = JSON.stringify(await seal(current.key, JSON.parse(body) as unknown, aad(method, target.pathname, 'request')));
  }
  return { url: target.toString(), init: { ...init, headers, body }, method, pathname: target.pathname };
}

/** fetch() through the encrypted channel, re-handshaking once if the server no longer accepts the key. */
export async function secureFetch(url: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const current = await getChannel(attempt > 0);
    if (!current) return fetch(url, init);
    const sealed = await sealRequest(url, init, current);
    const response = await openResponse(await fetch(sealed.url, sealed.init), current.key, sealed.method, sealed.pathname);
    if (attempt === 0 && (await isKeyRejected(response))) continue;
    return response;
  }
}

export { isKeyRejected };

/** Testing hook. */
export function __resetChannel(): void {
  channel = null;
}
