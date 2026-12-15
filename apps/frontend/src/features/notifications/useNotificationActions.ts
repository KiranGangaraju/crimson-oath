'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { isAppRelativeLink, type NotificationItem } from '@vellum/shared';
import { useApiMutation } from '@/hooks/useApiMutation';
import { deleteNotification, INBOX_KEYS, markNotification } from './api';

/** Per-notification actions shared by the bell and the page; every write refreshes both views. */
export function useNotificationActions() {
  const router = useRouter();
  const toggle = useApiMutation(useCallback((item: NotificationItem) => markNotification(item.id, !item.read), []), { invalidate: INBOX_KEYS });
  const remove = useApiMutation(useCallback((item: NotificationItem) => deleteNotification(item.id), []), {
    invalidate: INBOX_KEYS,
    successMessage: 'Notification deleted',
  });
  const { run: markRead } = useApiMutation(useCallback((item: NotificationItem) => markNotification(item.id, true), []), {
    invalidate: INBOX_KEYS,
    errorToast: false,
  });

  /** Opening marks it read and follows its link (only ever an in-app path). */
  const open = useCallback(
    (item: NotificationItem) => {
      if (!item.read) void markRead(item).catch(() => undefined);
      if (item.link && isAppRelativeLink(item.link)) router.push(item.link);
    },
    [markRead, router],
  );

  return {
    open,
    toggle: (item: NotificationItem) => void toggle.run(item).catch(() => undefined),
    remove: (item: NotificationItem) => void remove.run(item).catch(() => undefined),
    pending: toggle.isPending || remove.isPending,
  };
}
