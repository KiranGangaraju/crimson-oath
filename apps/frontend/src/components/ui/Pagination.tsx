import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta } from '@vellum/shared';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';

function pages(current: number, total: number): (number | 'gap')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...set].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1]! > 1 ? (['gap', p] as const) : [p]));
}

export function Pagination({ meta, onPageChange, label = 'results' }: { meta: PaginationMeta; onPageChange: (page: number) => void; label?: string }) {
  const from = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.page * meta.pageSize, meta.total);
  const btn = 'inline-flex size-9 items-center justify-center rounded-md text-sm transition-colors disabled:opacity-35 disabled:pointer-events-none';
  return (
    <nav aria-label="Pagination" className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="tabular text-[13px] text-ink-3" aria-live="polite">
        Showing <span className="text-ink-2">{formatNumber(from)}–{formatNumber(to)}</span> of <span className="text-ink-2">{formatNumber(meta.total)}</span> {label}
      </p>
      <div className="flex items-center gap-1">
        <button type="button" className={cn(btn, 'text-ink-2 hover:bg-sunken')} disabled={meta.page <= 1} onClick={() => onPageChange(meta.page - 1)} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </button>
        {pages(meta.page, meta.totalPages).map((p, i) =>
          p === 'gap' ? (
            <span key={`gap-${i}`} className="px-1 text-ink-3" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-current={p === meta.page ? 'page' : undefined}
              aria-label={`Page ${p}`}
              onClick={() => onPageChange(p)}
              className={cn(btn, 'tabular', p === meta.page ? 'bg-ink font-medium text-canvas' : 'text-ink-2 hover:bg-sunken')}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className={cn(btn, 'text-ink-2 hover:bg-sunken')} disabled={meta.page >= meta.totalPages} onClick={() => onPageChange(meta.page + 1)} aria-label="Next page">
          <ChevronRight className="size-4" />
        </button>
      </div>
    </nav>
  );
}
