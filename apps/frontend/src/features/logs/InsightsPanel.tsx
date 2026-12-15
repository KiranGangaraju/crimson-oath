'use client';

import { Activity, Gauge, Lock, TriangleAlert } from 'lucide-react';
import { API_LOG_RANGES, type ApiLogRange } from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { StatCard } from '@/components/data-display/StatCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { fetchStats, statsKey } from './api';
import { formatMs, formatPercent } from './LogBadges';
import { MethodChart, RequestsOverTimeChart, SlowRoutesTable, StatusClassChart } from './LogCharts';

const RANGE_LABELS: Record<ApiLogRange, string> = { '24h': 'Last 24 hours', '7d': 'Last 7 days', '30d': 'Last 30 days' };
const isRange = (value: string): value is ApiLogRange => (API_LOG_RANGES as readonly string[]).includes(value);

export function InsightsPanel() {
  const [state, update] = useQueryState({ range: '24h' });
  const range: ApiLogRange = isRange(state.range) ? state.range : '24h';
  const stats = useApiQuery(statsKey(range), (signal) => fetchStats(range, signal));
  const data = stats.data?.range === range ? stats.data : undefined;
  const loading = !data;
  const errorRate = data ? (data.clientErrors + data.serverErrors) / Math.max(1, data.total) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-ink-3">
          {RANGE_LABELS[range]} · health checks, API docs and reads of these logs are not recorded.
        </p>
        <div role="group" aria-label="Time range" className="blade-sm inline-flex border border-line bg-surface p-1 shadow-card">
          {API_LOG_RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => update({ range: r }, false)}
              className={cn(
                'h-8 px-4 font-mono uppercase tracking-wider text-[12px] font-semibold transition-colors',
                r === range ? 'bg-accent-gradient text-white shadow-glow' : 'text-ink-2 hover:text-ink',
              )}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {stats.error && !data ? (
        <ErrorState error={stats.error} onRetry={stats.refetch} />
      ) : (
        <>
          <div className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Requests" icon={<Activity />} loading={loading} value={data ? formatNumber(data.total) : '—'} hint={RANGE_LABELS[range]} />
            <StatCard
              label="Error rate"
              icon={<TriangleAlert />}
              loading={loading}
              value={data ? formatPercent(errorRate) : '—'}
              hint={data ? `5xx ${formatPercent(data.serverErrorRate)} · 4xx ${formatPercent(data.clientErrorRate)}` : undefined}
            />
            <StatCard
              label="p95 latency"
              icon={<Gauge />}
              loading={loading}
              value={data ? formatMs(data.latency.p95) : '—'}
              hint={data ? `p50 ${formatMs(data.latency.p50)} · p99 ${formatMs(data.latency.p99)}` : undefined}
            />
            <StatCard label="Encrypted" icon={<Lock />} loading={loading} value={data ? formatPercent(data.encryptedShare) : '—'} hint="Sent over the secure payload channel" />
          </div>

          {data ? (
            <div className="space-y-6 animate-rise">
              <RequestsOverTimeChart stats={data} />
              <div className="grid gap-6 lg:grid-cols-2">
                <StatusClassChart stats={data} />
                <MethodChart stats={data} />
              </div>
              <SlowRoutesTable stats={data} />
            </div>
          ) : (
            <div className="space-y-6" role="status" aria-label="Loading insights">
              <Skeleton className="h-80 w-full rounded-xl" />
              <div className="grid gap-6 lg:grid-cols-2">
                <Skeleton className="h-56 rounded-xl" />
                <Skeleton className="h-56 rounded-xl" />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
