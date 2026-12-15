import {
  NOTIFICATION_LIMITS,
  type BroadcastInput,
  type BroadcastResult,
  type NotificationClearStatus,
  type NotificationItem,
  type NotificationPreferenceRow,
  type NotificationPreferencesInput,
  type NotificationsDeleted,
  type NotificationsUpdated,
  type UnreadCount,
} from '@vellum/shared';
import { invalidateQueries } from '@/hooks/useApiQuery';
import { api } from '@/lib/api/client';

/** Shared cache keys: the header bell and the page read and invalidate the same entries. */
export const NOTIFICATIONS_KEY = 'notifications';
export const UNREAD_KEY = `${NOTIFICATIONS_KEY}:unread-count`;
export const LATEST_KEY = `${NOTIFICATIONS_KEY}:latest`;
export const LIST_KEY = `${NOTIFICATIONS_KEY}:list`;
export const PREFERENCES_KEY = `${NOTIFICATIONS_KEY}:preferences`;
/** Everything that shows inbox state (but not preferences). */
export const INBOX_KEYS = [UNREAD_KEY, LATEST_KEY, LIST_KEY];

export const refreshInbox = () => invalidateQueries(...INBOX_KEYS);

export const fetchUnreadCount = (signal?: AbortSignal) => api.get<UnreadCount>('/notifications/unread-count', { signal });

export const fetchLatest = (signal?: AbortSignal) =>
  api.list<NotificationItem>('/notifications', { query: { pageSize: NOTIFICATION_LIMITS.bellPreview }, signal });

export const fetchNotifications = (query: { status: string; type: string; page: string; pageSize: number }, signal?: AbortSignal) =>
  api.list<NotificationItem>('/notifications', { query, signal });

export const fetchPreferences = (signal?: AbortSignal) => api.get<NotificationPreferenceRow[]>('/notifications/preferences', { signal });

export const markNotification = (id: string, read: boolean) => api.patch<NotificationItem>(`/notifications/${id}`, { read });
export const markAllRead = () => api.post<NotificationsUpdated>('/notifications/read-all');
export const deleteNotification = (id: string) => api.delete(`/notifications/${id}`);
export const clearNotifications = (status: NotificationClearStatus) => api.send<NotificationsDeleted>('/notifications', { method: 'DELETE', query: { status } });
export const savePreferences = (input: NotificationPreferencesInput) => api.put<NotificationPreferenceRow[]>('/notifications/preferences', input);
export const broadcast = (input: BroadcastInput) => api.post<BroadcastResult>('/notifications/broadcast', { ...input, link: input.link || undefined });

/** "99+" keeps the badge a fixed, compact width. */
export function formatUnread(count: number): string {
  return count > 99 ? '99+' : String(count);
}
