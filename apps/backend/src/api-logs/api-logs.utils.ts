import { API_LOG_LIMITS, type ApiLogRange, type ApiLogTimePoint } from '@vellum/shared';

/** AppSetting key holding the retention period in days. */
export const RETENTION_SETTING_KEY = 'logs.retentionDays';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** Prefixes (matched on a path-segment boundary) that are never recorded. */
const ALWAYS_SKIPPED = ['/api/v1/health', '/api/docs'];
/** Reading the logs would otherwise flood the logs with their own polling. */
const SKIPPED_FOR_GET = ['/api/v1/logs'];

const underPrefix = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Removes the query string and fragment and caps the length. Query values are never stored. */
export function requestPath(url: string): string {
  const end = url.search(/[?#]/);
  const path = end === -1 ? url : url.slice(0, end);
  return (path || '/').slice(0, API_LOG_LIMITS.pathMax);
}

/** Requests the API logger ignores: CORS preflights, health probes, API docs, and reads of the logs themselves. */
export function shouldSkipRequest(method: string, path: string): boolean {
  const verb = method.toUpperCase();
  const normalized = path.toLowerCase().replace(/\/+$/, '') || '/';
  if (verb === 'OPTIONS') return true;
  if (ALWAYS_SKIPPED.some((prefix) => underPrefix(normalized, prefix))) return true;
  if (verb === 'GET' && SKIPPED_FOR_GET.some((prefix) => underPrefix(normalized, prefix))) return true;
  return false;
}

/** Validates a stored retention value; anything unexpected falls back to the default. */
export function parseRetentionDays(value: unknown): number {
  const days = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isInteger(days) && days >= API_LOG_LIMITS.retentionDaysMin && days <= API_LOG_LIMITS.retentionDaysMax
    ? days
    : API_LOG_LIMITS.retentionDaysDefault;
}

export interface StatsWindow {
  unit: 'hour' | 'day';
  from: Date;
  to: Date;
  /** Bucket starts as ISO strings, oldest first (24 hours, or 7 / 30 days). */
  buckets: string[];
}

/** Aligned buckets ending with the current (partial) hour or day, in UTC. */
export function statsWindow(range: ApiLogRange, now: Date = new Date()): StatsWindow {
  const unit = range === '24h' ? 'hour' : 'day';
  const step = unit === 'hour' ? HOUR_MS : DAY_MS;
  const count = range === '24h' ? 24 : range === '7d' ? 7 : 30;
  const current =
    unit === 'hour'
      ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours())
      : Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = current - (count - 1) * step;
  const buckets = Array.from({ length: count }, (_, i) => new Date(start + i * step).toISOString());
  return { unit, from: new Date(start), to: now, buckets };
}

/** Joins aggregated rows onto every bucket so the series has no gaps. Rows outside the window are ignored. */
export function zeroFill(buckets: string[], rows: { bucket: string; total: number; errors: number }[]): ApiLogTimePoint[] {
  const byBucket = new Map(rows.map((row) => [new Date(row.bucket).toISOString(), row]));
  return buckets.map((bucket) => {
    const row = byBucket.get(bucket);
    return { bucket, total: Number(row?.total ?? 0), errors: Number(row?.errors ?? 0) };
  });
}

/** Rounds a latency to 0.1 ms; null (no rows) becomes 0. */
export function roundMs(value: number | string | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

export const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/** Cells starting with these characters are executed as formulas by spreadsheet apps. */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

/** RFC 4180 cell with a CSV-injection guard: formula-looking text is prefixed with a single quote. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text: string;
  if (typeof value === 'string') text = value;
  else if (typeof value === 'number' || typeof value === 'boolean') text = String(value);
  else if (value instanceof Date) text = value.toISOString();
  else text = JSON.stringify(value);
  if (FORMULA_TRIGGER.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
