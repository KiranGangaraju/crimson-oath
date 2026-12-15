'use client';

import { CountUp } from '@/components/ui/CountUp';
import { useState } from 'react';
import type { DashboardSummary } from '@vellum/shared';
import { CATEGORY_SWATCH } from '@/components/shared/badges';
import { formatBytes, formatNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { ChartCard, DataTableSimple } from './ChartCard';

const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });

/** Nice upper bound for a count axis: 1, 2, 5 × 10^n. */
function niceMax(value: number): number {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 5, 10]) if (step * pow >= value) return step * pow;
  return value;
}

/** Single-series daily bars: one colour, recessive grid, hover/focus tooltip per bar. */
export function UploadsChart({ data }: { data: DashboardSummary['uploadsByDay'] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.count)));
  const ticks = [max, max / 2, 0];
  const total = data.reduce((s, d) => s + d.count, 0);

  const chart = (
    <div className="font-chart">
      <div className="relative flex h-48 gap-3">
        <div className="relative w-5 text-right text-[11px] text-ink-3 tabular" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${100 - (t / max) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-chart-grid" style={{ top: `${100 - (t / max) * 100}%` }} aria-hidden />
          ))}
          <ol className="absolute inset-0 flex items-end justify-between gap-[2px] border-b border-chart-axis" aria-label="Uploads per day">
            {data.map((d, i) => (
              <li
                key={d.date}
                className="relative flex h-full max-w-6 flex-1 items-end justify-center outline-none"
                tabIndex={0}
                aria-label={`${dayLabel(d.date)}: ${d.count} upload${d.count === 1 ? '' : 's'}`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              >
                <span
                  className={cn('w-full rounded-t-[4px] bg-chart-bar transition-opacity', active !== null && active !== i && 'opacity-50')}
                  style={{ height: d.count ? `max(${(d.count / max) * 100}%, 3px)` : 0 }}
                />
                {active === i && (
                  <span role="tooltip" className="pointer-events-none absolute bottom-full z-10 mb-2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap text-ink shadow-pop">
                    <span className="block text-ink-3">{dayLabel(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                    <span className="tabular font-medium">{d.count}</span> upload{d.count === 1 ? '' : 's'}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
      {data.length > 0 && (
        <div className="mt-2 flex justify-between pl-7 text-[11px] text-ink-3" aria-hidden>
          <span>{dayLabel(data[0]!.date)}</span>
          <span>{dayLabel(data[Math.floor(data.length / 2)]!.date)}</span>
          <span>{dayLabel(data[data.length - 1]!.date)}</span>
        </div>
      )}
    </div>
  );

  return (
    <ChartCard
      title="Uploads"
      description={`${formatNumber(total)} in the last 30 days`}
      chart={chart}
      table={<DataTableSimple caption="Uploads per day" headers={['Day', 'Uploads']} rows={data.map((d) => [dayLabel(d.date), d.count])} />}
    />
  );
}

/** Ranked horizontal bars; one series colour, the category swatch carries identity, values are direct-labelled. */
export function CategoryChart({ data }: { data: DashboardSummary['documentsByCategory'] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const rows = data.slice(0, 7);
  const chart = rows.length ? (
    <ul className="space-y-3">
      {rows.map((d) => (
        <li key={d.id ?? 'none'}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <span className={cn('size-2 shrink-0 rounded-full', d.color ? CATEGORY_SWATCH[d.color] : 'bg-ink-3')} aria-hidden />
              <span className="truncate">{d.name}</span>
            </span>
            <CountUp value={formatNumber(d.count)} className="text-ink-2" />
          </div>
          <div className="h-2 rounded-full bg-sunken">
            <div className="h-full origin-left animate-grow-x rounded-full bg-chart-bar" style={{ width: `${(d.count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p className="py-8 text-center text-sm text-ink-3">No documents yet.</p>
  );
  return (
    <ChartCard
      title="By category"
      description="Documents you can access"
      chart={chart}
      table={<DataTableSimple caption="Documents by category" headers={['Category', 'Documents']} rows={data.map((d) => [d.name, d.count])} />}
    />
  );
}

const KIND_ORDER = ['pdf', 'office', 'image', 'text'] as const;
const KIND_LABELS: Record<string, string> = { pdf: 'PDF', office: 'Office', image: 'Images', text: 'Text & data' };
const KIND_COLOR: Record<string, string> = { pdf: 'bg-chart-1', office: 'bg-chart-2', image: 'bg-chart-3', text: 'bg-chart-4' };

/** Part-to-whole as one segmented bar; fixed colour order per kind, legend + labels because of light-mode contrast. */
export function FileTypeChart({ data }: { data: DashboardSummary['documentsByType'] }) {
  const byKind = new Map(data.map((d) => [d.kind, d]));
  const rows = KIND_ORDER.map((kind) => ({ kind, count: byKind.get(kind)?.count ?? 0, bytes: byKind.get(kind)?.bytes ?? 0 }));
  const total = rows.reduce((s, r) => s + r.count, 0);
  const chart = total ? (
    <div className="font-chart">
      <div className="flex h-6 gap-[2px] overflow-hidden rounded-[4px]" role="img" aria-label={rows.map((r) => `${KIND_LABELS[r.kind]} ${r.count}`).join(', ')}>
        {rows
          .filter((r) => r.count > 0)
          .map((r) => (
            <div key={r.kind} className={KIND_COLOR[r.kind]} style={{ width: `${(r.count / total) * 100}%` }} title={`${KIND_LABELS[r.kind]}: ${r.count}`} />
          ))}
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3">
        {rows.map((r) => (
          <li key={r.kind} className="flex items-start gap-2 text-[13px]">
            <span className={cn('mt-1 size-2.5 shrink-0 rounded-[3px]', KIND_COLOR[r.kind])} aria-hidden />
            <span>
              <span className="block text-ink">{KIND_LABELS[r.kind]}</span>
              <span className="tabular text-ink-3">
                {r.count} · {Math.round((r.count / total) * 100)}% · {formatBytes(r.bytes)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  ) : (
    <p className="py-8 text-center text-sm text-ink-3">No documents yet.</p>
  );
  return (
    <ChartCard
      title="File types"
      description={`${formatNumber(total)} documents`}
      chart={chart}
      table={<DataTableSimple caption="Documents by file type" headers={['Type', 'Documents', 'Size']} rows={rows.map((r) => [KIND_LABELS[r.kind] ?? r.kind, r.count, formatBytes(r.bytes)])} />}
    />
  );
}
