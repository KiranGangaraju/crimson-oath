'use client';

import { CalendarClock, ChevronDown, ChevronsUp, Circle, CircleCheck, CircleDot, Equal, Eye, Flame } from 'lucide-react';
import { useId, useSyncExternalStore, type ReactNode } from 'react';
import {
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  dueState,
  type AccentColor,
  type TaskPriority,
  type TaskStatus,
  type UserRef,
} from '@vellum/shared';
import { Avatar } from '@/components/ui/Avatar';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { toneVar } from './tones';

// ─── Today (local calendar date), read outside render ────────────────────────

const noopSubscribe = () => () => undefined;
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Today's date as YYYY-MM-DD in the viewer's time zone ('' during server rendering). */
export function useToday(): string {
  return useSyncExternalStore(noopSubscribe, localToday, () => '');
}

// ─── Progress ring ───────────────────────────────────────────────────────────

/** Circular progress with a gradient stroke from the project tone into the scene accent. */
export function ProgressRing({ value, tone, size = 56, stroke = 6, label, children }: { value: number; tone?: AccentColor; size?: number; stroke?: number; label: string; children?: ReactNode }) {
  const gradientId = `ring-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${clamped}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: tone ? toneVar(tone) : 'var(--accent)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--accent-2)' }} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-sunken" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="butt"
          stroke={`url(#${gradientId})`}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out-soft"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center">{children ?? <span className="tabular text-[13px] font-bold text-ink">{clamped}%</span>}</span>
    </div>
  );
}

// ─── Avatars ─────────────────────────────────────────────────────────────────

export function AvatarStack({ users, total, max = 4, size = 'sm' }: { users: UserRef[]; total?: number; max?: number; size?: 'xs' | 'sm' }) {
  const shown = users.slice(0, max);
  const extra = (total ?? users.length) - shown.length;
  return (
    <ul className="flex items-center -space-x-2" aria-label={`${total ?? users.length} member${(total ?? users.length) === 1 ? '' : 's'}`}>
      {shown.map((u) => (
        <li key={u.id} className="transition-transform duration-200 hover:z-10 hover:-translate-y-0.5" title={u.fullName}>
          <Avatar name={u.fullName} src={u.avatarUrl} size={size} />
          <span className="sr-only">{u.fullName}</span>
        </li>
      ))}
      {extra > 0 && (
        <li className={cn('tabular relative inline-flex items-center justify-center rounded-sm bg-accent-soft font-semibold text-accent-text ring-2 ring-surface', size === 'xs' ? 'size-6 text-[10px]' : 'size-8 text-xs')}>
          +{extra}
        </li>
      )}
    </ul>
  );
}

// ─── Status and priority ─────────────────────────────────────────────────────

export const STATUS_TONE: Record<TaskStatus, AccentColor> = { TODO: 'slate', IN_PROGRESS: 'ocean', IN_REVIEW: 'violet', DONE: 'forest' };

const STATUS_ICON: Record<TaskStatus, ReactNode> = {
  TODO: <Circle aria-hidden />,
  IN_PROGRESS: <CircleDot aria-hidden />,
  IN_REVIEW: <Eye aria-hidden />,
  DONE: <CircleCheck aria-hidden />,
};

const STATUS_TEXT: Record<TaskStatus, string> = {
  TODO: 'text-tone-slate',
  IN_PROGRESS: 'text-tone-ocean',
  IN_REVIEW: 'text-tone-violet',
  DONE: 'text-tone-forest',
};

export function StatusIcon({ status, className }: { status: TaskStatus; className?: string }) {
  return <span className={cn('inline-flex [&>svg]:size-4', STATUS_TEXT[status], className)}>{STATUS_ICON[status]}</span>;
}

export function StatusPill({ status }: { status: TaskStatus }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-sm border border-line bg-surface-2 px-2.5 text-xs font-medium whitespace-nowrap text-ink-2">
      <StatusIcon status={status} className="[&>svg]:size-3.5" />
      {TASK_STATUS_LABELS[status]}
    </span>
  );
}

const PRIORITY: Record<TaskPriority, { icon: ReactNode; className: string }> = {
  URGENT: { icon: <Flame aria-hidden />, className: 'text-tone-crimson bg-tone-crimson/12' },
  HIGH: { icon: <ChevronsUp aria-hidden />, className: 'text-tone-sunset bg-tone-sunset/12' },
  MEDIUM: { icon: <Equal aria-hidden />, className: 'text-tone-ocean bg-tone-ocean/12' },
  LOW: { icon: <ChevronDown aria-hidden />, className: 'text-tone-slate bg-tone-slate/12' },
};

/** Coloured priority glyph; pass `withLabel` to show the word too. */
export function PriorityIcon({ priority, withLabel }: { priority: TaskPriority; withLabel?: boolean }) {
  const p = PRIORITY[priority];
  return (
    <span
      className={cn('inline-flex h-6 items-center gap-1 rounded-sm text-xs font-semibold [&>svg]:size-3.5', p.className, withLabel ? 'px-2' : 'w-6 justify-center')}
      title={`${TASK_PRIORITY_LABELS[priority]} priority`}
    >
      {p.icon}
      {withLabel ? TASK_PRIORITY_LABELS[priority] : <span className="sr-only">{TASK_PRIORITY_LABELS[priority]} priority</span>}
    </span>
  );
}

// ─── Due dates ───────────────────────────────────────────────────────────────

const DUE_STYLE = {
  overdue: 'bg-danger-soft text-danger font-semibold',
  'due-soon': 'bg-warning-soft text-warning font-semibold',
  upcoming: 'bg-sunken text-ink-2',
  done: 'bg-success-soft text-success line-through decoration-1',
  none: '',
} as const;

const DUE_HINT = { overdue: 'Overdue', 'due-soon': 'Due soon', upcoming: 'Due', done: 'Was due', none: '' } as const;

export function DueBadge({ dueDate, status, compact }: { dueDate: string | null; status: TaskStatus; compact?: boolean }) {
  const today = useToday();
  if (!dueDate) return null;
  const state = today ? dueState(dueDate, status, today) : 'upcoming';
  return (
    <span className={cn('inline-flex h-6 items-center gap-1 rounded-sm px-2 text-xs whitespace-nowrap', DUE_STYLE[state])} title={`${DUE_HINT[state]} ${formatDate(dueDate)}`}>
      <CalendarClock className="size-3.5" aria-hidden />
      {!compact && state === 'overdue' && <span>Overdue ·</span>}
      <span className="sr-only">{DUE_HINT[state]}</span>
      {formatDate(dueDate)}
    </span>
  );
}
