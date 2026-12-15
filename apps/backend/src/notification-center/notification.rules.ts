import {
  NOTIFICATION_PREFERENCE_DEFAULTS,
  NOTIFICATION_TYPE_LABELS,
  NOTIFICATION_TYPE_VALUES,
  isAppRelativeLink,
  isNotificationType,
  type FieldError,
  type NotificationPreferenceRow,
} from '@vellum/shared';

export { isAppRelativeLink };

export interface StoredPreference {
  type: string;
  inApp: boolean;
  email: boolean;
}

/**
 * One row per known notification type, in catalogue order: stored choices win, everything else falls back to
 * the defaults. Stored rows for types that no longer exist are ignored.
 */
export function mergePreferences(stored: readonly StoredPreference[]): NotificationPreferenceRow[] {
  return NOTIFICATION_TYPE_VALUES.map((type) => {
    const saved = stored.find((p) => p.type === type);
    return {
      type,
      label: NOTIFICATION_TYPE_LABELS[type],
      inApp: saved?.inApp ?? NOTIFICATION_PREFERENCE_DEFAULTS.inApp,
      email: saved?.email ?? NOTIFICATION_PREFERENCE_DEFAULTS.email,
    };
  });
}

/** Business-rule problems in a replacement preference list: unknown types and duplicates. */
export function preferenceProblems(list: readonly { type: string }[]): FieldError[] {
  const errors: FieldError[] = [];
  const seen = new Set<string>();
  list.forEach((item, index) => {
    if (!isNotificationType(item.type)) {
      errors.push({ field: `preferences.${index}.type`, message: 'Unknown notification type' });
    } else if (seen.has(item.type)) {
      errors.push({ field: `preferences.${index}.type`, message: 'Each notification type can appear only once' });
    }
    seen.add(item.type);
  });
  return errors;
}
