'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, Radio, ScrollText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  API_LOG_LIMITS,
  API_LOG_METHODS,
  STATUS_CLASSES,
  type ApiRequestLogEntry,
  type SortOrder,
} from '@vellum/shared';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { FilterPanel } from '@/components/data-display/FilterPanel';
import { SearchBar } from '@/components/data-display/SearchBar';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { cn } from '@/lib/cn';
import { formatNumber, formatRelative } from '@/lib/format';
import { fetchRequests, fetchStats, LOGS_KEY, statsKey } from './api';
import { DebouncedNumberInput } from './DebouncedInput';
import { DurationBar, EncryptedMark, MethodBadge, STATUS_LABELS, StatusPill } from './LogBadges';
import { RequestDetailDrawer } from './RequestDetailDrawer';

const DEFAULTS = {
  search: '',
  method: '',
  statusClass: '',
  status: '',
  userId: '',
  from: '',
  to: '',
  minDurationMs: '',
  encrypted: '',
  sortBy: 'createdAt',
  sortOrder: 'desc',
  page: '1',
  entry: '',
};
const FILTER_KEYS = [
  'method',
  'statusClass',
  'status',
  'userId',
  'from',
  'to',
  'minDurationMs',
  'encrypted',
] as const;
const CLEARED = Object.fromEntries(FILTER_KEYS.map((k) => [k, ''])) as Record<
  (typeof FILTER_KEYS)[number],
  string
>;
const LIVE_INTERVAL_MS = 5_000;

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});
const dayFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

/** datetime-local (local wall time) → ISO for the API. */
function toIso(local: string): string | undefined {
  if (!local) return undefined;
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Refetches on an interval while enabled, but only while the browser tab is visible (and once on return). */
function useLiveRefresh(enabled: boolean, refetch: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (document.visibilityState === 'visible') refetch();
    };
    const timer = setInterval(tick, LIVE_INTERVAL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [enabled, refetch]);
}

export function RequestsPanel() {
  const [state, update] = useQueryState(DEFAULTS);
  const [live, setLive] = useState(false);
  const invalidRange = Boolean(state.from && state.to && state.from > state.to);
  const query = {
    search: state.search || undefined,
    method: state.method || undefined,
    statusClass: state.statusClass || undefined,
    status: state.status || undefined,
    userId: state.userId || undefined,
    from: toIso(state.from),
    to: toIso(state.to),
    minDurationMs: state.minDurationMs || undefined,
    encrypted: state.encrypted || undefined,
    sortBy: state.sortBy,
    sortOrder: state.sortOrder,
    page: state.page,
    pageSize: 50,
  };
  const list = useApiQuery(
    invalidRange ? null : `${LOGS_KEY}:requests:${JSON.stringify(query)}`,
    (signal) => fetchRequests(query, signal),
  );
  const stats = useApiQuery(statsKey('24h'), (signal) => fetchStats('24h', signal));
  useLiveRefresh(live, list.refetch);

  const rows = list.data?.data;
  const p95 = stats.data?.latency.p95;
  const activeFilters = FILTER_KEYS.filter((k) => state[k] !== DEFAULTS[k]).length;
  const selected = rows?.find((r) => r.id === state.entry);
  const userName = rows?.find((r) => r.user?.id === state.userId)?.user?.fullName;
  const sort = { by: state.sortBy, order: state.sortOrder as SortOrder };
  const open = (id: string) => update({ entry: id }, false);

  return (
    <section
      className="blade glow-frame overflow-hidden rounded-xl border border-line bg-surface shadow-card"
      aria-label="API requests"
    >
      <ConsoleBar total={list.data?.meta.total} live={live} onLiveChange={setLive} p95={p95} />
      <FilterPanel
        activeCount={activeFilters}
        onClear={() => update(CLEARED)}
        stacked
        search={
          <SearchBar
            value={state.search}
            onSearch={(search) => update({ search })}
            placeholder="Path contains…"
            label="Search request paths"
          />
        }
      >
        <Select
          aria-label="Method"
          value={state.method}
          onChange={(e) => update({ method: e.target.value })}
          placeholder="Any method"
          options={API_LOG_METHODS.map((m) => ({ value: m, label: m }))}
        />
        <Select
          aria-label="Status class"
          value={state.statusClass}
          onChange={(e) => update({ statusClass: e.target.value })}
          placeholder="Any status"
          options={STATUS_CLASSES.map((c) => ({ value: c, label: `${c} · ${STATUS_LABELS[c]}` }))}
        />
        <div className="w-28">
          <DebouncedNumberInput
            value={state.status}
            onCommit={(status) => update({ status })}
            label="Exact status code"
            placeholder="Code"
            min={100}
            max={599}
          />
        </div>
        <div className="w-32">
          <DebouncedNumberInput
            value={state.minDurationMs}
            onCommit={(minDurationMs) => update({ minDurationMs })}
            label="Minimum duration in milliseconds"
            placeholder="≥ ms"
            min={0}
            max={API_LOG_LIMITS.minDurationMax}
            suffix="ms"
          />
        </div>
        <Select
          aria-label="Channel"
          value={state.encrypted}
          onChange={(e) => update({ encrypted: e.target.value })}
          placeholder="Any channel"
          options={[
            { value: 'true', label: 'Encrypted' },
            { value: 'false', label: 'Plain (TLS only)' },
          ]}
        />
        <label className="flex items-center gap-2 text-[13px] text-ink-3">
          From
          <Input
            type="datetime-local"
            value={state.from}
            max={state.to || undefined}
            onChange={(e) => update({ from: e.target.value })}
            aria-label="From time"
            invalid={invalidRange}
            className="tabular w-auto"
          />
        </label>
        <label className="flex items-center gap-2 text-[13px] text-ink-3">
          To
          <Input
            type="datetime-local"
            value={state.to}
            min={state.from || undefined}
            onChange={(e) => update({ to: e.target.value })}
            aria-label="To time"
            invalid={invalidRange}
            className="tabular w-auto"
          />
        </label>
        {state.userId && (
          <span className="blade-sm inline-flex h-8 items-center gap-1.5 border border-line-strong bg-accent-soft pr-1 pl-3 font-mono text-[12px] uppercase text-[13px] text-accent-text">
            User: {userName ?? 'selected'}
            <button
              type="button"
              onClick={() => update({ userId: '' })}
              aria-label="Remove user filter"
              className="flex size-6 items-center justify-center hover:bg-surface"
            >
              <X className="size-3.5" />
            </button>
          </span>
        )}
      </FilterPanel>

      {invalidRange ? (
        <p role="alert" className="px-5 py-10 text-center text-sm text-danger">
          The start time must be before the end time.
        </p>
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={list.refetch} />
      ) : !rows ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ScrollText />}
          title={activeFilters || state.search ? 'No requests match' : 'No requests recorded yet'}
          description={
            activeFilters || state.search
              ? 'Try widening the time range or clearing filters.'
              : 'API calls appear here a couple of seconds after they finish.'
          }
          action={
            (activeFilters > 0 || state.search) && (
              <Button variant="secondary" onClick={() => update({ ...CLEARED, search: '' })}>
                Clear search and filters
              </Button>
            )
          }
        />
      ) : (
        <RequestsTable
          rows={rows}
          p95={p95}
          sort={sort}
          onSort={(sortBy, sortOrder) => update({ sortBy, sortOrder })}
          onOpen={open}
          selectedId={state.entry}
          dimmed={list.isFetching && !live}
        />
      )}
      {list.data && list.data.meta.total > 0 && !invalidRange && (
        <Pagination
          meta={list.data.meta}
          onPageChange={(page) => update({ page: String(page) }, false)}
          label="requests"
        />
      )}

      <RequestDetailDrawer
        id={state.entry || null}
        fallback={selected}
        p95={p95}
        onClose={() => update({ entry: '' }, false)}
        onFilterUser={(userId) => update({ userId, entry: '' })}
      />
    </section>
  );
}

function ConsoleBar({
  total,
  live,
  onLiveChange,
  p95,
}: {
  total: number | undefined;
  live: boolean;
  onLiveChange: (live: boolean) => void;
  p95: number | undefined;
}) {
  return (
    <div className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden border-b border-line bg-surface-2 px-4 py-2.5">
      <div
        aria-hidden
        className="halftone pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-30"
      />
      <div className="relative flex min-w-0 items-center gap-3">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rotate-45 bg-tone-crimson/70" />
          <span className="size-2.5 rotate-45 bg-tone-gold/70" />
          <span className="size-2.5 rotate-45 bg-tone-forest/70" />
        </span>
        <span className="truncate font-mono text-[12px] text-ink-3">
          ~/api/<span className="text-accent-text">requests.log</span>
        </span>
        {total !== undefined && (
          <span
            className="tabular rounded-xs border border-line bg-sunken px-2 py-0.5 font-mono uppercase text-[11px] text-ink-2"
            aria-live="polite"
          >
            {formatNumber(total)} entries
          </span>
        )}
        {p95 !== undefined && p95 > 0 && (
          <span className="hidden font-mono text-[11px] text-ink-3 md:inline">
            bars scaled to p95 (24h)
          </span>
        )}
      </div>
      <button
        type="button"
        aria-pressed={live}
        onClick={() => onLiveChange(!live)}
        className={cn(
          'blade-sm relative inline-flex h-8 items-center gap-2 border px-3 font-mono text-[12px] font-bold tracking-widest uppercase transition-colors',
          live
            ? 'border-transparent bg-accent-gradient text-white shadow-glow'
            : 'border-line-strong bg-surface text-ink-2 hover:text-ink',
        )}
      >
        <span className="relative flex size-2" aria-hidden>
          {live && <span className="absolute inset-0 animate-ping bg-white/80" />}
          <span className={cn('relative size-2 rotate-45', live ? 'bg-white' : 'bg-ink-3')} />
        </span>
        <Radio className="size-3.5" aria-hidden />
        Live
        <span className="sr-only">{live ? '(refreshing every 5 seconds)' : '(off)'}</span>
      </button>
    </div>
  );
}

function SortHeader({
  label,
  field,
  sort,
  onSort,
  align = 'left',
}: {
  label: string;
  field: string;
  sort: { by: string; order: SortOrder };
  onSort: (by: string, order: SortOrder) => void;
  align?: 'left' | 'right';
}) {
  const active = sort.by === field;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('h-10 px-3 font-medium', align === 'right' ? 'text-right' : 'text-left')}
    >
      <button
        type="button"
        onClick={() => onSort(field, active && sort.order === 'desc' ? 'asc' : 'desc')}
        className="-mx-1 inline-flex items-center gap-1 rounded-xs px-1 uppercase hover:text-ink"
      >
        {label}
        {active ? (
          sort.order === 'asc' ? (
            <ArrowUp className="size-3" />
          ) : (
            <ArrowDown className="size-3" />
          )
        ) : (
          <ArrowUpDown className="size-3 opacity-40" />
        )}
      </button>
    </th>
  );
}

function RequestsTable({
  rows,
  p95,
  sort,
  onSort,
  onOpen,
  selectedId,
  dimmed,
}: {
  rows: ApiRequestLogEntry[];
  p95: number | undefined;
  sort: { by: string; order: SortOrder };
  onSort: (by: string, order: SortOrder) => void;
  onOpen: (id: string) => void;
  selectedId: string;
  dimmed: boolean;
}) {
  return (
    <div
      className={cn('overflow-x-auto transition-opacity', dimmed && 'opacity-60')}
      aria-busy={dimmed || undefined}
    >
      <table className="w-full border-collapse text-[13px]">
        <caption className="sr-only">
          API requests, newest first. Select a path to see details.
        </caption>
        <thead>
          <tr className="border-b border-line text-[11px] tracking-wider text-ink-3 uppercase">
            <SortHeader label="Time" field="createdAt" sort={sort} onSort={onSort} />
            <th scope="col" className="h-10 px-3 text-left font-medium">
              Method
            </th>
            <th scope="col" className="h-10 px-3 text-left font-medium">
              Path
            </th>
            <SortHeader label="Status" field="status" sort={sort} onSort={onSort} />
            <SortHeader
              label="Duration"
              field="durationMs"
              sort={sort}
              onSort={onSort}
              align="right"
            />
            <th scope="col" className="hidden h-10 px-3 text-left font-medium lg:table-cell">
              User
            </th>
            <th scope="col" className="h-10 w-8 px-3 text-center font-medium">
              <span className="sr-only">Encrypted</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => {
            const created = new Date(row.createdAt);
            return (
              <tr
                key={row.id}
                onClick={() => onOpen(row.id)}
                className={cn(
                  'group cursor-pointer transition-colors hover:bg-surface-2',
                  selectedId === row.id && 'bg-accent-soft',
                )}
              >
                <td className="px-3 py-2 pl-4 whitespace-nowrap">
                  <time
                    dateTime={row.createdAt}
                    title={created.toLocaleString()}
                    className="block font-mono text-[12px] text-ink tabular"
                  >
                    {timeFormat.format(created)}
                  </time>
                  <span className="block text-[11px] text-ink-3">
                    {dayFormat.format(created)} · {formatRelative(row.createdAt)}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <MethodBadge method={row.method} />
                </td>
                <td className="max-w-[22rem] px-3 py-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(row.id);
                    }}
                    className="block max-w-full truncate rounded-xs text-left font-mono text-[12.5px] text-ink group-hover:text-accent-text"
                    title={row.route ?? row.path}
                  >
                    {row.path}
                  </button>
                </td>
                <td className="px-3 py-2">
                  <StatusPill status={row.status} />
                </td>
                <td className="px-3 py-2 text-right">
                  <DurationBar ms={row.durationMs} p95={p95} />
                </td>
                <td className="hidden px-3 py-2 lg:table-cell">
                  {row.user ? (
                    <span className="flex max-w-[12rem] items-center gap-2">
                      <Avatar name={row.user.fullName} src={row.user.avatarUrl} size="xs" />
                      <span className="truncate text-ink-2">{row.user.fullName}</span>
                    </span>
                  ) : (
                    <span className="text-ink-3">Anonymous</span>
                  )}
                </td>
                <td className="px-3 py-2 pr-4 text-center">
                  <EncryptedMark encrypted={row.encrypted} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-3 p-5" role="status" aria-label="Loading requests">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-5 w-14" />
          <Skeleton className="h-3.5 flex-1" />
          <Skeleton className="h-5 w-12" />
          <Skeleton className="hidden h-3.5 w-24 md:block" />
        </div>
      ))}
    </div>
  );
}
