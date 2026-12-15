import { cn } from '@/lib/cn';

export function ProgressBar({ value, label, className }: { value: number; label: string; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className={className}>
      <div className="mb-1.5 flex justify-between text-xs text-ink-3">
        <span>{label}</span>
        <span className="tabular">{pct}%</span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-1.5 overflow-hidden rounded-full bg-sunken">
        <div className={cn('h-full rounded-full bg-accent transition-[width] duration-200 ease-out')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
