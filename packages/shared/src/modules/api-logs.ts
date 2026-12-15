/* API contracts (types + zod schemas) for the api-logs module. */
import { z } from 'zod';
import type { UserRef } from '../types';

export const API_LOG_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type ApiLogMethod = (typeof API_LOG_METHODS)[number];

export const STATUS_CLASSES = ['2xx', '3xx', '4xx', '5xx'] as const;
export type StatusClass = (typeof STATUS_CLASSES)[number];

export const API_LOG_RANGES = ['24h', '7d', '30d'] as const;
export type ApiLogRange = (typeof API_LOG_RANGES)[number];

export const API_LOG_SORT_FIELDS = ['createdAt', 'durationMs', 'status'] as const;
export type ApiLogSortField = (typeof API_LOG_SORT_FIELDS)[number];

export const API_LOG_LIMITS = {
  retentionDaysMin: 1,
  retentionDaysMax: 365,
  retentionDaysDefault: 30,
  pathMax: 300,
  routeMax: 200,
  exportMaxRows: 10_000,
  minDurationMax: 600_000,
} as const;

/** Maps an HTTP status to its class; informational (1xx) responses never reach the log and count as 2xx. */
export function statusClassOf(status: number): StatusClass {
  if (status >= 500) return '5xx';
  if (status >= 400) return '4xx';
  if (status >= 300) return '3xx';
  return '2xx';
}

/** Inclusive lower / exclusive upper status bound of a class. */
export function statusClassRange(cls: StatusClass): { gte: number; lt: number } {
  const base = Number(cls[0]) * 100;
  return { gte: base, lt: base + 100 };
}

export interface ApiRequestLogEntry {
  id: string;
  requestId: string;
  method: string;
  /** Path without its query string. */
  path: string;
  /** Route template, e.g. /api/v1/documents/:id, when the request matched a handler. */
  route: string | null;
  status: number;
  durationMs: number;
  /** The request travelled over the application-layer encrypted channel. */
  encrypted: boolean;
  user: UserRef | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface ApiLogQuery {
  page?: number;
  pageSize?: number;
  method?: ApiLogMethod;
  statusClass?: StatusClass;
  status?: number;
  userId?: string;
  search?: string;
  from?: string;
  to?: string;
  minDurationMs?: number;
  encrypted?: 'true' | 'false';
  sortBy?: ApiLogSortField;
  sortOrder?: 'asc' | 'desc';
}

export interface ApiLogTimePoint {
  /** Bucket start, ISO-8601 UTC (hour for 24h, day for 7d / 30d). */
  bucket: string;
  total: number;
  /** 4xx + 5xx responses. */
  errors: number;
}

export interface ApiLogRouteStat {
  method: string;
  route: string;
  count: number;
  errors: number;
  p95: number;
}

export interface ApiLogStats {
  range: ApiLogRange;
  bucket: 'hour' | 'day';
  from: string;
  to: string;
  total: number;
  clientErrors: number;
  serverErrors: number;
  /** 0..1 share of 4xx responses. */
  clientErrorRate: number;
  /** 0..1 share of 5xx responses. */
  serverErrorRate: number;
  /** 0..1 share of requests on the encrypted channel. */
  encryptedShare: number;
  latency: { p50: number; p95: number; p99: number };
  byStatusClass: { statusClass: StatusClass; count: number }[];
  byMethod: { method: string; count: number }[];
  topRoutes: ApiLogRouteStat[];
  series: ApiLogTimePoint[];
}

export interface ApiLogSettings {
  retentionDays: number;
}

export interface ApiLogPurgeResult {
  deleted: number;
}

export const apiLogSettingsSchema = z.object({
  retentionDays: z
    .number({ error: 'Enter a number of days' })
    .int('Use a whole number of days')
    .min(API_LOG_LIMITS.retentionDaysMin, `Keep logs for at least ${API_LOG_LIMITS.retentionDaysMin} day`)
    .max(API_LOG_LIMITS.retentionDaysMax, `Keep logs for at most ${API_LOG_LIMITS.retentionDaysMax} days`),
});
export type ApiLogSettingsInput = z.infer<typeof apiLogSettingsSchema>;

export const apiLogPurgeSchema = z.object({
  before: z
    .string()
    .trim()
    .min(1, 'Choose a date')
    .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid date')
    .refine((value) => Date.parse(value) <= Date.now(), 'The date cannot be in the future'),
});
export type ApiLogPurgeInput = z.infer<typeof apiLogPurgeSchema>;
