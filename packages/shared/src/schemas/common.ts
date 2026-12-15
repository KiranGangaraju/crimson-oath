import { z } from 'zod';
import { FIELD_LIMITS, PASSWORD_POLICY } from '../constants';
import { NAME_REGEX, passwordIssues } from '../validation';

export const emailField = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .max(FIELD_LIMITS.emailMax, 'Email is too long')
  .pipe(z.email('Enter a valid email address'));

export const nameField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(FIELD_LIMITS.nameMax, `${label} must be at most ${FIELD_LIMITS.nameMax} characters`)
    .regex(NAME_REGEX, `${label} can only contain letters, spaces, apostrophes and hyphens`);

export const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be at most ${max} characters`);

export const passwordField = z
  .string()
  .min(1, 'Password is required')
  .max(PASSWORD_POLICY.maxLength, `Use at most ${PASSWORD_POLICY.maxLength} characters`);

/** Adds the password policy and confirmation match to an object containing the given keys. */
export function refinePassword<T extends Record<string, unknown>>(
  data: T,
  ctx: z.RefinementCtx,
  keys: { password: keyof T & string; confirm: keyof T & string; email?: string },
): void {
  const password = String(data[keys.password] ?? '');
  const issues = passwordIssues(password, keys.email);
  if (password && issues.length > 0) {
    ctx.addIssue({ code: 'custom', path: [keys.password], message: issues[0] });
  }
  if (data[keys.confirm] !== data[keys.password]) {
    ctx.addIssue({ code: 'custom', path: [keys.confirm], message: 'Passwords do not match' });
  }
}

export const uuidOrEmpty = z.union([z.literal(''), z.uuid('Invalid selection')]);
