import {
  AlarmClock,
  Bell,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Megaphone,
  MessageSquareText,
  type LucideIcon,
} from 'lucide-react';
import { NOTIFICATION_TYPE_LABELS, type NotificationItem, type NotificationType } from '@vellum/shared';
import { cn } from '@/lib/cn';

interface TypeMeta {
  icon: LucideIcon;
  /** Short name for filters and chips. */
  short: string;
  /** Tile colours, built from the shared tone palette so every scene and theme stays legible. */
  tile: string;
}

const META: Record<NotificationType, TypeMeta> = {
  'task.assigned': { icon: ClipboardCheck, short: 'Task assigned', tile: 'bg-tone-violet/14 text-tone-violet' },
  'task.commented': { icon: MessageSquareText, short: 'Task comment', tile: 'bg-tone-slate/14 text-tone-slate' },
  'task.due_soon': { icon: AlarmClock, short: 'Due soon', tile: 'bg-tone-sunset/14 text-tone-sunset' },
  'project.added': { icon: FolderKanban, short: 'Project', tile: 'bg-tone-forest/14 text-tone-forest' },
  'event.invited': { icon: CalendarPlus, short: 'Invitation', tile: 'bg-tone-sakura/14 text-tone-sakura' },
  'event.updated': { icon: CalendarClock, short: 'Event changed', tile: 'bg-tone-gold/16 text-tone-gold' },
  'event.cancelled': { icon: CalendarX2, short: 'Event cancelled', tile: 'bg-tone-crimson/14 text-tone-crimson' },
  'document.shared': { icon: FileText, short: 'Shared document', tile: 'bg-tone-ocean/14 text-tone-ocean' },
  'system.announcement': { icon: Megaphone, short: 'Announcement', tile: 'bg-accent-gradient text-white shadow-glow' },
};

const FALLBACK: TypeMeta = { icon: Bell, short: 'Notification', tile: 'bg-accent-soft text-accent-text' };

export function typeMeta(type: string): TypeMeta {
  return META[type as NotificationType] ?? FALLBACK;
}

export const TYPE_FILTER_OPTIONS = (Object.keys(NOTIFICATION_TYPE_LABELS) as NotificationType[]).map((type) => ({
  value: type,
  label: META[type].short,
}));

export function TypeIcon({ type, size = 'md', className }: { type: string; size?: 'xs' | 'sm' | 'md'; className?: string }) {
  const meta = typeMeta(type);
  const Icon = meta.icon;
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center',
        size === 'xs' ? 'size-7 rounded-lg [&>svg]:size-3.5' : size === 'sm' ? 'size-9 rounded-xl [&>svg]:size-4' : 'size-11 rounded-xl [&>svg]:size-5',
        meta.tile,
        className,
      )}
    >
      <Icon />
    </span>
  );
}

export type DayGroup = 'Today' | 'Yesterday' | 'Earlier';

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Buckets notifications (already newest first) by the viewer's local calendar day, keeping their order. */
export function groupByDay(items: readonly NotificationItem[], now: Date = new Date()): { label: DayGroup; items: NotificationItem[] }[] {
  const today = startOfDay(now);
  const yesterday = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: Record<DayGroup, NotificationItem[]> = { Today: [], Yesterday: [], Earlier: [] };
  for (const item of items) {
    const created = new Date(item.createdAt).getTime();
    groups[created >= today ? 'Today' : created >= yesterday ? 'Yesterday' : 'Earlier'].push(item);
  }
  return (['Today', 'Yesterday', 'Earlier'] as const).filter((label) => groups[label].length > 0).map((label) => ({ label, items: groups[label] }));
}
