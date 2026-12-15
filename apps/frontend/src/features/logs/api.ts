import type { ActivityEntry, ApiLogRange, ApiLogSettings, ApiLogStats, ApiRequestLogEntry, PaginatedResponse } from '@vellum/shared';
import { api, buildUrl, ensureFreshSession } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

export const LOGS_KEY = 'logs';
export const ACTIVITY_KEY = 'activity';

export const statsKey = (range: ApiLogRange) => `${LOGS_KEY}:stats:${range}`;
export const SETTINGS_KEY = `${LOGS_KEY}:settings`;

export type RequestQuery = Record<string, string | number | undefined>;

export const fetchRequests = (query: RequestQuery, signal: AbortSignal): Promise<PaginatedResponse<ApiRequestLogEntry>> =>
  api.list<ApiRequestLogEntry>('/logs/requests', { query, signal });

export const fetchRequest = (id: string, signal: AbortSignal) => api.get<ApiRequestLogEntry>(`/logs/requests/${id}`, { signal });

export const fetchStats = (range: ApiLogRange, signal: AbortSignal) => api.get<ApiLogStats>('/logs/requests/stats', { query: { range }, signal });

export const fetchSettings = (signal: AbortSignal) => api.get<ApiLogSettings>('/logs/settings', { signal });

export const fetchActivity = (query: RequestQuery, signal: AbortSignal) => api.list<ActivityEntry>('/activity', { query, signal });

export const deleteRequest = (id: string) => api.delete(`/logs/requests/${id}`);

export const purgeRequests = (before: string) => api.send<{ deleted: number }>('/logs/requests', { method: 'DELETE', query: { before } });

export const saveSettings = (settings: ApiLogSettings) => api.put<ApiLogSettings>('/logs/settings', settings);

function filenameFrom(disposition: string | null): string {
  const match = disposition && /filename="([^"]+)"/.exec(disposition);
  return match?.[1] ?? `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
}

/**
 * The CSV export streams text/csv, so it bypasses the encrypted JSON channel: a plain authenticated GET over TLS,
 * saved through a temporary blob link.
 */
export async function downloadAuditCsv(filters: RequestQuery): Promise<void> {
  await ensureFreshSession();
  let response: Response;
  try {
    response = await fetch(buildUrl('/logs/audit/export', filters), { credentials: 'include', headers: { Accept: 'text/csv' } });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  if (!response.ok) throw await ApiError.fromResponse(response);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filenameFrom(response.headers.get('Content-Disposition'));
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
