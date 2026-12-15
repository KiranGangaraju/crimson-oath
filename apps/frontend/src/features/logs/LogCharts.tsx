'use client';

import { CountUp } from '@/components/ui/CountUp';
import { useState } from 'react';
import type { ApiLogStats } from '@vellum/shared';
import { ChartCard, DataTableSimple } from '@/features/dashboard/ChartCard';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { formatMs, formatPercent, MethodBadge, STATUS_BAR, STATUS_LABELS } from './LogBadges';

/** Nice upper bound for a count axis: 1, 2, 5 × 10^n. */
export function niceMax(value: number): number {
  if (value <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 5, 10]) if (step * pow >= value) return step * pow;
  return value;
}

export function bucketLabel(iso: string, bucket: 'hour' | 'day', long = false): string {
  const date = new Date(iso);
  if (bucket === 'hour') {
    return date.toLocaleString(undefined, long ? { weekday: 'short', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString(undefined, long ? { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

const SERIES = [
  { key: 'total', label: 'All requests', stroke: 'stroke-chart-1', swatch: 'bg-chart-1' },
  { key: 'errors', label: 'Errors (4xx + 5xx)', stroke: 'stroke-chart-2', swatch: 'bg-chart-2' },
] as const;

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-ink-2" aria-label="Legend">
      {SERIES.map((s) => (
        <li key={s.key} className="flex items-center gap-2">
          <span className={cn('h-0.5 w-4 rounded-full', s.swatch)} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * Two series on one count axis: total (area + line) and errors (line). A crosshair + tooltip follows the pointer or
 * keyboard focus; marks are drawn in a stretched SVG with non-scaling 2px strokes, labels stay in HTML.
 */
export function RequestsOverTimeChart({ stats }: { stats: ApiLogStats }) {
  const [active, setActive] = useState<number | null>(null);
  const { series, bucket } = stats;
  const n = series.length;
  const max = niceMax(Math.max(0, ...series.map((p) => p.total)));
  const ticks = [max, max / 2, 0];
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => 100 - (v / max) * 100;
  const line = (key: 'total' | 'errors') => series.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p[key])}`).join(' ');
  const area = `${line('total')} L${x(n - 1)},100 L${x(0)},100 Z`;
  const point = active !== null ? series[active] : undefined;
  const leftPct = active !== null ? x(active) : 0;

  const chart = (
    <div className="font-chart">
      <Legend />
      <div className="relative mt-4 flex h-56 gap-3">
        <div className="relative w-8 text-right text-[11px] text-ink-3 tabular" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${y(t)}%` }}>
              {formatNumber(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-chart-grid" style={{ top: `${y(t)}%` }} aria-hidden />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible border-b border-chart-axis" aria-hidden>
            <path d={area} className="fill-chart-1 opacity-15" />
            {SERIES.map((s) => (
              <path key={s.key} d={line(s.key)} className={cn('fill-none', s.stroke)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {point && (
            <>
              <div className="pointer-events-none absolute inset-y-0 w-px bg-line-strong" style={{ left: `${leftPct}%` }} aria-hidden />
              {SERIES.map((s) => (
                <span
                  key={s.key}
                  aria-hidden
                  className={cn('pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface-solid', s.swatch)}
                  style={{ left: `${leftPct}%`, top: `${y(point[s.key])}%` }}
                />
              ))}
              <div
                role="tooltip"
                className={cn(
                  'pointer-events-none absolute top-2 z-10 rounded-md border border-line bg-surface px-3 py-2 text-xs whitespace-nowrap text-ink shadow-pop',
                  leftPct > 60 ? '-translate-x-[calc(100%+12px)]' : 'translate-x-3',
                )}
                style={{ left: `${leftPct}%` }}
              >
                <span className="mb-1 block text-ink-3">{bucketLabel(point.bucket, bucket, true)}</span>
                {SERIES.map((s) => (
                  <span key={s.key} className="flex items-center gap-2">
                    <span className={cn('h-0.5 w-3 rounded-full', s.swatch)} aria-hidden />
                    {s.label}
                    <span className="ml-auto pl-3 font-medium tabular">{formatNumber(point[s.key])}</span>
                  </span>
                ))}
              </div>
            </>
          )}
          <ol className="absolute inset-0 flex" aria-label="Requests over time" onMouseLeave={() => setActive(null)}>
            {series.map((p, i) => (
              <li
                key={p.bucket}
                tabIndex={0}
                className="h-full flex-1 outline-none focus-visible:bg-accent-soft"
                aria-label={`${bucketLabel(p.bucket, bucket, true)}: ${p.total} requests, ${p.errors} errors`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            ))}
          </ol>
        </div>
      </div>
      {n > 0 && (
        <div className="mt-2 flex justify-between pl-11 text-[11px] text-ink-3" aria-hidden>
          <span>{bucketLabel(series[0]!.bucket, bucket)}</span>
          <span>{bucketLabel(series[Math.floor(n / 2)]!.bucket, bucket)}</span>
          <span>{bucketLabel(series[n - 1]!.bucket, bucket)}</span>
        </div>
      )}
    </div>
  );

  return (
    <ChartCard
      title="Requests over time"
      description={bucket === 'hour' ? 'Hourly, last 24 hours' : `Daily, last ${n} days`}
      chart={chart}
      table={
        <DataTableSimple
          caption="Requests and errors per time bucket"
          headers={[bucket === 'hour' ? 'Hour' : 'Day', 'Requests', 'Errors']}
          rows={series.map((p) => [bucketLabel(p.bucket, bucket, true), p.total, p.errors])}
        />
      }
    />
  );
}

/** Status classes are states, so the reserved status colours apply here; every bar is also labelled. */
export function StatusClassChart({ stats }: { stats: ApiLogStats }) {
  const max = Math.max(1, ...stats.byStatusClass.map((c) => c.count));
  const chart = stats.total ? (
    <ul className="space-y-3.5">
      {stats.byStatusClass.map((c) => (
        <li key={c.statusClass}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[13px]">
            <span className="flex items-center gap-2">
              <span className="font-mono font-semibold text-ink">{c.statusClass}</span>
              <span className="text-ink-3">{STATUS_LABELS[c.statusClass]}</span>
            </span>
            <span className="tabular text-ink-2">
              {formatNumber(c.count)} <span className="text-ink-3">· {formatPercent(stats.total ? c.count / stats.total : 0)}</span>
            </span>
          </div>
          <div className="h-2 rounded-[2px] bg-sunken">
            <div className={cn('h-full rounded-[2px]', STATUS_BAR[c.statusClass])} style={{ width: c.count ? `max(${(c.count / max) * 100}%, 4px)` : 0 }} />
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p className="py-8 text-center text-sm text-ink-3">No requests in this range.</p>
  );
  return (
    <ChartCard
      title="By status"
      description="Responses per status class"
      chart={chart}
      table={<DataTableSimple caption="Requests by status class" headers={['Status class', 'Requests', 'Share']} rows={stats.byStatusClass.map((c) => [`${c.statusClass} ${STATUS_LABELS[c.statusClass]}`, c.count, formatPercent(stats.total ? c.count / stats.total : 0)])} />}
    />
  );
}

/** One series, one colour: the method badge carries identity, values are direct-labelled. */
export function MethodChart({ stats }: { stats: ApiLogStats }) {
  const max = Math.max(1, ...stats.byMethod.map((m) => m.count));
  const chart = stats.byMethod.length ? (
    <ul className="space-y-3.5">
      {stats.byMethod.map((m) => (
        <li key={m.method} className="grid grid-cols-[4.25rem_1fr_auto] items-center gap-3 text-[13px]">
          <MethodBadge method={m.method} />
          <div className="h-2 rounded-[2px] bg-sunken">
            <div className="h-full origin-left animate-grow-x rounded-[2px] bg-chart-bar" style={{ width: `max(${(m.count / max) * 100}%, 4px)` }} />
          </div>
          <CountUp value={formatNumber(m.count)} className="min-w-12 text-right text-ink-2" />
        </li>
      ))}
    </ul>
  ) : (
    <p className="py-8 text-center text-sm text-ink-3">No requests in this range.</p>
  );
  return (
    <ChartCard
      title="By method"
      description="Requests per HTTP verb"
      chart={chart}
      table={<DataTableSimple caption="Requests by method" headers={['Method', 'Requests']} rows={stats.byMethod.map((m) => [m.method, m.count])} />}
    />
  );
}

/** The busiest routes, ranked by p95 latency, each with a thin p95 bar. */
export function SlowRoutesTable({ stats }: { stats: ApiLogStats }) {
  const routes = [...stats.topRoutes].sort((a, b) => b.p95 - a.p95);
  const max = Math.max(1, ...routes.map((r) => r.p95));
  return (
    <section className="blade glow-frame overflow-hidden rounded-xl border border-line bg-surface shadow-card" aria-labelledby="slow-routes-title">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b border-line px-5 py-4">
        <div>
          <h2 id="slow-routes-title" className="slash-underline inline-block pb-1.5 font-display text-[15px] font-black tracking-wider uppercase">
            Slowest routes
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-3">The 8 busiest routes, ordered by p95 latency</p>
        </div>
      </header>
      {routes.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-3">No requests in this range.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">Busiest routes by p95 latency</caption>
            <thead>
              <tr className="border-b border-line text-left text-[11px] tracking-wider text-ink-3 uppercase">
                <th scope="col" className="h-10 px-5 font-medium">
                  Route
                </th>
                <th scope="col" className="h-10 px-3 text-right font-medium">
                  Requests
                </th>
                <th scope="col" className="hidden h-10 px-3 text-right font-medium sm:table-cell">
                  Errors
                </th>
                <th scope="col" className="h-10 px-5 text-right font-medium">
                  p95
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {routes.map((r) => (
                <tr key={`${r.method} ${r.route}`} className="hover:bg-surface-2">
                  <td className="max-w-[26rem] px-5 py-2.5">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <MethodBadge method={r.method} />
                      <span className="truncate font-mono text-[12.5px]" title={r.route}>
                        {r.route}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular text-ink-2">{formatNumber(r.count)}</td>
                  <td className="hidden px-3 py-2.5 text-right tabular text-ink-2 sm:table-cell">{formatNumber(r.errors)}</td>
                  <td className="px-5 py-2.5">
                    <span className="flex items-center justify-end gap-3">
                      <span className="h-1.5 w-24 overflow-hidden rounded-[2px] bg-sunken" aria-hidden>
                        <span className="block h-full rounded-[2px] bg-chart-bar" style={{ width: `${Math.max((r.p95 / max) * 100, 3)}%` }} />
                      </span>
                      <span className="w-16 text-right font-mono text-[12px] tabular">{formatMs(r.p95)}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
