import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { NotificationItem } from '@vellum/shared';
import { formatUnread } from '@/features/notifications/api';
import { groupByDay } from '@/features/notifications/notification-meta';
import { NotificationRow } from '@/features/notifications/NotificationRow';

const item = (overrides: Partial<NotificationItem> = {}): NotificationItem => ({
  id: 'n1',
  type: 'document.shared',
  title: 'A document was shared with you: Plan',
  body: null,
  link: '/documents/d1',
  actor: { id: 'u1', fullName: 'Aiko Tanaka', avatarUrl: null },
  read: false,
  readAt: null,
  createdAt: new Date().toISOString(),
  ...overrides,
});

describe('formatUnread', () => {
  it('caps the badge at 99+', () => {
    expect(formatUnread(0)).toBe('0');
    expect(formatUnread(99)).toBe('99');
    expect(formatUnread(100)).toBe('99+');
  });
});

describe('groupByDay', () => {
  it('buckets by local calendar day and keeps order', () => {
    const now = new Date(2026, 5, 10, 9, 0);
    const at = (d: number, h: number) => new Date(2026, 5, d, h).toISOString();
    const groups = groupByDay(
      [item({ id: 'a', createdAt: at(10, 8) }), item({ id: 'b', createdAt: at(10, 0) }), item({ id: 'c', createdAt: at(9, 23) }), item({ id: 'd', createdAt: at(1, 12) })],
      now,
    );
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Today', ['a', 'b']],
      ['Yesterday', ['c']],
      ['Earlier', ['d']],
    ]);
    expect(groupByDay([], now)).toEqual([]);
  });
});

describe('NotificationRow', () => {
  it('opens, toggles and deletes with accessible controls', () => {
    const onOpen = vi.fn();
    const onToggle = vi.fn();
    const onDelete = vi.fn();
    const n = item();
    render(<NotificationRow item={n} onOpen={onOpen} onToggle={onToggle} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('button', { name: /unread: a document was shared/i }));
    fireEvent.click(screen.getByRole('button', { name: /mark .* as read/i }));
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(onOpen).toHaveBeenCalledWith(n);
    expect(onToggle).toHaveBeenCalledWith(n);
    expect(onDelete).toHaveBeenCalledWith(n);
  });

  it('offers mark-as-unread once read', () => {
    render(<NotificationRow item={item({ read: true, readAt: new Date().toISOString() })} onOpen={vi.fn()} onToggle={vi.fn()} />);
    expect(screen.getByRole('button', { name: /mark .* as unread/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });
});
