import { z } from 'zod';

const schema = z.object({
  apiUrl: z.url().transform((v) => v.replace(/\/$/, '')),
  payloadEncryption: z.boolean(),
});

// NEXT_PUBLIC_* values are inlined at build time, so they must be referenced literally.
export const env = schema.parse({
  // Application-layer payload encryption (on unless explicitly switched off).
  payloadEncryption: process.env.NEXT_PUBLIC_PAYLOAD_ENCRYPTION !== 'off',
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1',
});

export const apiOrigin = new URL(env.apiUrl).origin;
