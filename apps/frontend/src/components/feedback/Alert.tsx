import { CheckCircle2, Info, TriangleAlert, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const STYLES = {
  info: { icon: Info, box: 'bg-info-soft border-info/20', text: 'text-info' },
  success: { icon: CheckCircle2, box: 'bg-success-soft border-success/20', text: 'text-success' },
  warning: { icon: TriangleAlert, box: 'bg-warning-soft border-warning/25', text: 'text-warning' },
  danger: { icon: XCircle, box: 'bg-danger-soft border-danger/20', text: 'text-danger' },
} as const;

export function Alert({ tone = 'info', title, children, action, className }: { tone?: keyof typeof STYLES; title?: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  const style = STYLES[tone];
  const Icon = style.icon;
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-md border p-3.5', style.box, className)}>
      <Icon aria-hidden className={cn('mt-0.5 size-[18px] shrink-0', style.text)} />
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className={cn('font-medium', style.text)}>{title}</p>}
        {children && <div className={cn('text-ink-2', title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
