/* API contracts (types + zod schemas) for the notifications module. */
import { z } from 'zod';
import { NOTIFICATION_TYPES, type NotificationType } from '../constants';
import type { UserRef } from '../types';

export const NOTIFICATION_TYPE_VALUES = Object.values(NOTIFICATION_TYPES) as NotificationType[];

export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === 'string' && (NOTIFICATION_TYPE_VALUES as string[]).includes(value);
}

/** List filter: `GET /notifications?status=`. */
export const NOTIFICATION_STATUSES = ['all', 'unread', 'read'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/** Bulk delete scope: `DELETE /notifications?status=`. Unread notifications are never bulk-deleted on their own. */
export const NOTIFICATION_CLEAR_STATUSES = ['read', 'all'] as const;
export type NotificationClearStatus = (typeof NOTIFICATION_CLEAR_STATUSES)[number];

export const NOTIFICATION_LIMITS = {
  titleMax: 160,
  bodyMax: 1000,
  linkMax: 300,
  /** How many notifications the header bell shows. */
  bellPreview: 8,
} as const;

/** Defaults applied when a person has never saved a preference for a type. */
export const NOTIFICATION_PREFERENCE_DEFAULTS = { inApp: true, email: false } as const;

export type NotificationActor = Pick<UserRef, 'id' | 'fullName' | 'avatarUrl'>;

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  /** App-relative path, e.g. `/documents/<id>`. */
  link: string | null;
  actor: NotificationActor | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface UnreadCount {
  count: number;
}

export interface NotificationPreferenceRow {
  type: NotificationType;
  label: string;
  inApp: boolean;
  email: boolean;
}

export interface NotificationsUpdated {
  updated: number;
}

export interface NotificationsDeleted {
  deleted: number;
}

export interface BroadcastResult {
  recipients: number;
}

/**
 * True for a path inside this app: starts with a single "/", and cannot be turned into an absolute or
 * protocol-relative URL by browsers ("//host", "/\host", control characters or whitespace).
 */
export function isAppRelativeLink(value: string): boolean {
  if (!value.startsWith('/')) return false;
  if (value.startsWith('//') || value.startsWith('/\\')) return false;
  if (value.includes('\\')) return false;
  if ([...value].some((ch) => ch.charCodeAt(0) <= 32 || ch.charCodeAt(0) === 127)) return false;
  return value.length <= NOTIFICATION_LIMITS.linkMax;
}

export const markNotificationSchema = z.object({ read: z.boolean() });
export type MarkNotificationInput = z.infer<typeof markNotificationSchema>;

export const notificationPreferenceSchema = z.object({
  type: z.enum(NOTIFICATION_TYPE_VALUES as [NotificationType, ...NotificationType[]]),
  inApp: z.boolean(),
  email: z.boolean(),
});

export const notificationPreferencesSchema = z.object({
  preferences: z
    .array(notificationPreferenceSchema)
    .max(NOTIFICATION_TYPE_VALUES.length)
    .refine((list) => new Set(list.map((p) => p.type)).size === list.length, 'Each notification type can appear only once'),
});
export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesSchema>;

export const broadcastSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Title must be at least 2 characters')
    .max(NOTIFICATION_LIMITS.titleMax, `Title must be at most ${NOTIFICATION_LIMITS.titleMax} characters`),
  body: z
    .string()
    .trim()
    .min(1, 'Write a message')
    .max(NOTIFICATION_LIMITS.bodyMax, `Message must be at most ${NOTIFICATION_LIMITS.bodyMax} characters`),
  link: z
    .string()
    .trim()
    .max(NOTIFICATION_LIMITS.linkMax, `Link must be at most ${NOTIFICATION_LIMITS.linkMax} characters`)
    .refine((v) => v === '' || isAppRelativeLink(v), 'Use a path inside the app that starts with "/", e.g. /documents'),
});
export type BroadcastInput = z.infer<typeof broadcastSchema>;
