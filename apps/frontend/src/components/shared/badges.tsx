import { Building2, CircleCheck, CircleDashed, CircleSlash, Lock, Users } from 'lucide-react';
import type { CategoryColor, DocumentVisibility, UserStatus } from '@vellum/shared';
import { VISIBILITY_LABELS } from '@vellum/shared';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';

export function StatusBadge({ status }: { status: UserStatus }) {
  if (status === 'ACTIVE') return <Badge tone="success" icon={<CircleCheck className="size-3" />}>Active</Badge>;
  if (status === 'PENDING') return <Badge tone="warning" icon={<CircleDashed className="size-3" />}>Invited</Badge>;
  return <Badge tone="neutral" icon={<CircleSlash className="size-3" />}>Deactivated</Badge>;
}

const VISIBILITY_ICON = { PRIVATE: Lock, SHARED: Users, WORKSPACE: Building2 };

export function VisibilityBadge({ visibility }: { visibility: DocumentVisibility }) {
  const Icon = VISIBILITY_ICON[visibility];
  return (
    <Badge tone={visibility === 'PRIVATE' ? 'neutral' : 'accent'} icon={<Icon className="size-3" />}>
      {VISIBILITY_LABELS[visibility]}
    </Badge>
  );
}

/** Category identity: a swatch always paired with its name, never colour alone. */
export const CATEGORY_SWATCH: Record<CategoryColor, string> = {
  slate: 'bg-slate-500',
  teal: 'bg-teal-600',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
  sky: 'bg-sky-500',
  lime: 'bg-lime-600',
  orange: 'bg-orange-500',
};

export function CategoryTag({ category }: { category: { name: string; color: CategoryColor } | null }) {
  if (!category) return <span className="text-[13px] text-ink-3">Uncategorised</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
      <span aria-hidden className={cn('size-2 rounded-full', CATEGORY_SWATCH[category.color])} />
      {category.name}
    </span>
  );
}
