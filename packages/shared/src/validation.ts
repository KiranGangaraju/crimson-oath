import { PASSWORD_POLICY } from './constants';

export const PHONE_REGEX = /^\+?[0-9][0-9 ()-]{6,18}[0-9]$/;
export const TAG_REGEX = /^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u;
export const NAME_REGEX = /^[\p{L}\p{M}][\p{L}\p{M} '.-]*$/u;
export const MIN_AGE_YEARS = 16;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Returns human-readable reasons the password fails the policy; empty when it passes. */
export function passwordIssues(password: string, email?: string): string[] {
  const issues: string[] = [];
  if (password.length < PASSWORD_POLICY.minLength) {
    issues.push(`Use at least ${PASSWORD_POLICY.minLength} characters`);
  }
  if (password.length > PASSWORD_POLICY.maxLength) {
    issues.push(`Use at most ${PASSWORD_POLICY.maxLength} characters`);
  }
  if (!/[a-z]/.test(password)) issues.push('Add a lowercase letter');
  if (!/[A-Z]/.test(password)) issues.push('Add an uppercase letter');
  if (!/[0-9]/.test(password)) issues.push('Add a number');
  if (/^(.)\1+$/.test(password)) issues.push('Avoid repeating a single character');
  const local = email ? normalizeEmail(email).split('@')[0] : undefined;
  if (local && local.length >= 4 && password.toLowerCase().includes(local)) {
    issues.push('Do not include your email name');
  }
  return issues;
}

/** 0 (weak) to 4 (excellent) — guidance only, the policy above is the rule. */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  let score = 0;
  if (password.length >= PASSWORD_POLICY.minLength) score++;
  if (password.length >= 16) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return Math.min(score, 4) as 0 | 1 | 2 | 3 | 4;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Parses a YYYY-MM-DD string as a UTC date, rejecting impossible dates like 2025-02-30. */
export function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export function ageInYears(dateOfBirth: Date, now: Date = new Date()): number {
  let age = now.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const m = now.getUTCMonth() - dateOfBirth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dateOfBirth.getUTCDate())) age--;
  return age;
}

export function isFutureDate(value: string, now: Date = new Date()): boolean {
  const date = parseIsoDate(value);
  if (!date) return false;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return date.getTime() > today.getTime();
}

export function fileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}
