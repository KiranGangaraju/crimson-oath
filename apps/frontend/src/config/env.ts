import { z } from 'zod';

const schema = z.object({
  apiUrl: z.url().transform((v) => v.replace(/\/$/, '')),
});

// NEXT_PUBLIC_* values are inlined at build time, so they must be referenced literally.
export const env = schema.parse({
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1',
});

export const apiOrigin = new URL(env.apiUrl).origin;
