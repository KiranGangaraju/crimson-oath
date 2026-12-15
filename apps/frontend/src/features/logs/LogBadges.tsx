import { Lock } from 'lucide-react';
import { statusClassOf, type StatusClass } from '@vellum/shared';
import { cn } from '@/lib/cn';

/** Each verb gets its own tone so a column of methods scans at a glance; the verb text is always shown. */
const METHOD_TONES: Record<string, string> = {
  GET: 'text-tone-ocean bg-tone-ocean/10 border-tone-ocean/30',
  POST: 'text-tone-forest bg-tone-forest/10 border-tone-forest/30',
  PUT: 'text-tone-violet bg-tone-violet/10 border-tone-violet/30',
  PATCH: 'text-tone-gold bg-tone-gold/10 border-tone-gold/30',
  DELETE: 'text-tone-crimson bg-tone-crimson/10 border-tone-crimson/30',
};

export function MethodBadge({ method, className }: { method: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 min-w-[3.75rem] items-center justify-center rounded-xs border px-1.5 font-mono text-[10.5px] font-bold tracking-wider',
        METHOD_TONES[method] ?? 'border-line bg-sunken text-ink-2',
        className,
      )}
    >
      {method}
    </span>
  );
}

const STATUS_TONES: Record<StatusClass, string> = {
  '2xx': 'bg-success-soft text-success',
  '3xx': 'bg-info-soft text-info',
  '4xx': 'bg-warning-soft text-warning',
  '5xx': 'bg-danger-soft text-danger',
};
const STATUS_DOTS: Record<StatusClass, string> = { '2xx': 'bg-success', '3xx': 'bg-info', '4xx': 'bg-warning', '5xx': 'bg-danger' };
export const STATUS_LABELS: Record<StatusClass, string> = { '2xx': 'Success', '3xx': 'Redirect', '4xx': 'Client error', '5xx': 'Server error' };

/** The code itself is the label; colour reinforces the class (success / redirect / client / server error). */
export function StatusPill({ status }: { status: number }) {
  const cls = statusClassOf(status);
  return (
    <span className={cn('inline-flex h-5 items-center gap-1.5 rounded-xs px-2 font-mono text-[11px] font-semibold tabular', STATUS_TONES[cls])} title={STATUS_LABELS[cls]}>
      <span className={cn('size-1.5 rotate-45', STATUS_DOTS[cls])} aria-hidden />
      {status}
    </span>
  );
}

export function StatusClassDot({ statusClass, className }: { statusClass: StatusClass; className?: string }) {
  return <span className={cn('inline-block size-2.5 shrink-0 rounded-[3px]', STATUS_DOTS[statusClass], className)} aria-hidden />;
}
export const STATUS_BAR: Record<StatusClass, string> = STATUS_DOTS;

export function formatMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 2)} s`;
  if (ms >= 100) return `${Math.round(ms)} ms`;
  return `${ms.toFixed(1)} ms`;
}

export function formatPercent(fraction: number): string {
  if (fraction === 0) return '0%';
  const pct = fraction * 100;
  return `${pct < 1 ? pct.toFixed(2) : pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

/** Thin latency bar scaled to the p95: a full bar means "at or beyond p95". */
export function DurationBar({ ms, p95 }: { ms: number; p95: number | undefined }) {
  const scale = p95 && p95 > 0 ? p95 : undefined;
  const fraction = scale ? Math.min(1, ms / scale) : 0;
  const slow = scale !== undefined && ms > scale;
  return (
    <span className="flex items-center justify-end gap-2.5">
      <span className="tabular font-mono text-[12px] text-ink-2">{formatMs(ms)}</span>
      <span className="relative hidden h-1.5 w-16 overflow-hidden rounded-[2px] bg-sunken sm:block" aria-hidden>
        {scale !== undefined && (
          <span className={cn('absolute inset-y-0 left-0 rounded-[2px]', slow ? 'bg-warning' : 'bg-chart-bar')} style={{ width: `${Math.max(fraction * 100, 4)}%` }} />
        )}
      </span>
      {slow && <span className="sr-only">(slower than p95)</span>}
    </span>
  );
}

export function EncryptedMark({ encrypted, withLabel }: { encrypted: boolean; withLabel?: boolean }) {
  if (!encrypted) return withLabel ? <span className="text-ink-3">Plain (TLS only)</span> : null;
  return (
    <span className="inline-flex items-center gap-1.5 text-accent-text" title="Encrypted channel">
      <Lock className="size-3.5" aria-hidden />
      <span className={withLabel ? undefined : 'sr-only'}>Encrypted{withLabel ? ' channel' : ''}</span>
    </span>
  );
}
