import { Injectable } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createECDH,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import { ENCRYPTION, type EncryptedPayload, type HandshakeResponse } from '@vellum/shared';
import { AppConfigService } from '../config/app-config.service';

const KEY_TTL_MS = 12 * 60 * 60 * 1000;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const B64 = /^[A-Za-z0-9_-]+$/;

export class PayloadKeyError extends Error {}

function seal(key: Buffer, plaintext: Buffer, aad: string): { iv: Buffer; ct: Buffer } {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  return { iv, ct };
}

function open(key: Buffer, iv: Buffer, sealed: Buffer, aad: string): Buffer {
  if (iv.length !== IV_BYTES || sealed.length < TAG_BYTES) throw new PayloadKeyError('Malformed ciphertext');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(sealed.subarray(sealed.length - TAG_BYTES));
  try {
    return Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - TAG_BYTES)), decipher.final()]);
  } catch {
    throw new PayloadKeyError('Ciphertext failed authentication');
  }
}

function fromB64(value: string): Buffer {
  if (!B64.test(value)) throw new PayloadKeyError('Malformed encoding');
  return Buffer.from(value, 'base64url');
}

/**
 * Stateless application-layer encryption. Each browser derives its own AES-256-GCM key with the server through
 * ephemeral ECDH; the server never stores it, but hands back the key wrapped under a secret derived from
 * JWT_ACCESS_SECRET. Every message is bound (as AAD) to its method, path and direction, so ciphertext cannot be
 * replayed against another endpoint or reflected back as a response.
 */
@Injectable()
export class PayloadCryptoService {
  private readonly wrapKey: Buffer;

  constructor(config: AppConfigService) {
    this.wrapKey = Buffer.from(
      hkdfSync('sha256', config.jwtAccessSecret, Buffer.alloc(0), 'vellum-payload-wrap-v1', 32),
    );
  }

  handshake(clientPublicKey: string, now = Date.now()): HandshakeResponse {
    const clientKey = fromB64(clientPublicKey);
    if (clientKey.length !== 65 || clientKey[0] !== 0x04) throw new PayloadKeyError('Expected an uncompressed P-256 key');
    const ecdh = createECDH('prime256v1');
    const serverPublic = ecdh.generateKeys();
    let shared: Buffer;
    try {
      shared = ecdh.computeSecret(clientKey);
    } catch {
      throw new PayloadKeyError('Invalid public key');
    }
    const salt = randomBytes(16);
    const key = Buffer.from(hkdfSync('sha256', shared, salt, ENCRYPTION.hkdfInfo, 32));
    const expiresAt = now + KEY_TTL_MS;
    return {
      publicKey: serverPublic.toString('base64url'),
      salt: salt.toString('base64url'),
      keyToken: this.wrap(key, expiresAt),
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  /** Returns the session key carried by a token, or throws PayloadKeyError when it is forged or expired. */
  unwrap(token: string, now = Date.now()): Buffer {
    const raw = fromB64(token);
    if (raw.length !== IV_BYTES + 32 + 8 + TAG_BYTES) throw new PayloadKeyError('Malformed key token');
    const plain = open(this.wrapKey, raw.subarray(0, IV_BYTES), raw.subarray(IV_BYTES), 'key-token');
    const expiresAt = Number(plain.readBigUInt64BE(32));
    if (expiresAt <= now) throw new PayloadKeyError('Key token expired');
    return plain.subarray(0, 32);
  }

  encrypt(key: Buffer, value: unknown, aad: string): EncryptedPayload {
    const { iv, ct } = seal(key, Buffer.from(JSON.stringify(value), 'utf8'), aad);
    return { v: ENCRYPTION.version, iv: iv.toString('base64url'), ct: ct.toString('base64url') };
  }

  decrypt(key: Buffer, payload: unknown, aad: string): unknown {
    if (!isEncryptedPayload(payload)) throw new PayloadKeyError('Expected an encrypted payload');
    const plain = open(key, fromB64(payload.iv), fromB64(payload.ct), aad);
    try {
      return JSON.parse(plain.toString('utf8')) as unknown;
    } catch {
      throw new PayloadKeyError('Payload is not JSON');
    }
  }

  private wrap(key: Buffer, expiresAt: number): string {
    const expiry = Buffer.alloc(8);
    expiry.writeBigUInt64BE(BigInt(expiresAt));
    const { iv, ct } = seal(this.wrapKey, Buffer.concat([key, expiry]), 'key-token');
    return Buffer.concat([iv, ct]).toString('base64url');
  }
}

export function isEncryptedPayload(value: unknown): value is EncryptedPayload {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.v === ENCRYPTION.version && typeof v.iv === 'string' && typeof v.ct === 'string';
}

/** AAD shared with the browser: `<METHOD> <pathname> <direction>`. */
export function payloadAad(method: string, pathname: string, direction: 'request' | 'query' | 'response'): string {
  return `${method.toUpperCase()} ${pathname} ${direction}`;
}
