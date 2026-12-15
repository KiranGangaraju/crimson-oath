'use client';

import { CountUp } from '@/components/ui/CountUp';
import { Activity, Download } from 'lucide-react';
import { API_LOG_LIMITS } from '@vellum/shared';
import { ActivityTimeline } from '@/components/data-display/ActivityTimeline';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { FilterPanel } from '@/components/data-display/FilterPanel';
import { LoadingState } from '@/components/data-display/LoadingState';
import { Button } from '@/components/ui/Button';
import { DatePicker } from '@/components/ui/DatePicker';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiMutation } from '@/hooks/useApiMutation';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/format';
import { ACTIVITY_KEY, downloadAuditCsv, fetchActivity } from './api';

// Prefixed keys so the audit filters never collide with the request filters sharing this URL.
const DEFAULTS = { acategory: '', afrom: '', ato: '', aorder: 'desc', apage: '1' };
const CATEGORIES = [
  { value: 'auth', label: 'Sign-ins & security' },
  { value: 'profile', label: 'Profile' },
  { value: 'document', label: 'Documents' },
  { value: 'category', label: 'Categories' },
  { value: 'user', label: 'People' },
  { value: 'role', label: 'Roles' },
  { value: 'project', label: 'Projects' },
  { value: 'task', label: 'Tasks' },
  { value: 'event', label: 'Calendar' },
  { value: 'notification', label: 'Announcements' },
  { value: 'logs', label: 'Logs administration' },
];

export function AuditTrailPanel() {
  const { can } = useAuth();
  const [state, update] = useQueryState(DEFAULTS);
  const filter = (changes: Partial<typeof DEFAULTS>) => update({ ...changes, apage: '' }, false);
  const invalidRange = Boolean(state.afrom && state.ato && state.afrom > state.ato);
  const filters = { category: state.acategory || undefined, from: state.afrom || undefined, to: state.ato || undefined, sortOrder: state.aorder };
  const query = { ...filters, page: state.apage, pageSize: 25 };
  const list = useApiQuery(invalidRange ? null : `${ACTIVITY_KEY}:list:${JSON.stringify(query)}`, (signal) => fetchActivity(query, signal));
  const exporter = useApiMutation(() => downloadAuditCsv(filters), { successMessage: 'Audit trail exported' });
  const activeFilters = [state.acategory, state.afrom, state.ato].filter(Boolean).length;
  const canExport = can('activity.read');

  return (
    <section className="blade glow-frame overflow-hidden rounded-xl border border-line bg-surface shadow-card" aria-label="Audit trail">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2 px-5 py-3">
        <div>
          <h2 className="slash-underline inline-block pb-1.5 font-display text-[15px] font-black tracking-wider uppercase">Audit trail</h2>
          <p className="text-[13px] text-ink-3">
            {canExport ? 'Every recorded action across the workspace.' : 'Your own sign-ins, uploads and changes.'}
            {list.data && !invalidRange && <span> · <CountUp value={formatNumber(list.data.meta.total)} /> events</span>}
          </p>
        </div>
        {canExport && (
          <Button
            variant="secondary"
            size="sm"
            icon={<Download className="size-4" />}
            loading={exporter.isPending}
            disabled={invalidRange}
            onClick={() => void exporter.run().catch(() => undefined)}
            title={`CSV of the filtered trail, up to ${formatNumber(API_LOG_LIMITS.exportMaxRows)} rows`}
          >
            Export CSV
          </Button>
        )}
      </div>
      <FilterPanel activeCount={activeFilters} onClear={() => filter({ acategory: '', afrom: '', ato: '' })}>
        <Select aria-label="Type of activity" value={state.acategory} onChange={(e) => filter({ acategory: e.target.value })} placeholder="All activity" options={CATEGORIES} />
        <label className="flex items-center gap-2 text-[13px] text-ink-3">
          From
          <DatePicker value={state.afrom} max={state.ato || undefined} onChange={(e) => filter({ afrom: e.target.value })} aria-label="From date" invalid={invalidRange} />
        </label>
        <label className="flex items-center gap-2 text-[13px] text-ink-3">
          To
          <DatePicker value={state.ato} min={state.afrom || undefined} onChange={(e) => filter({ ato: e.target.value })} aria-label="To date" invalid={invalidRange} />
        </label>
        <Select
          aria-label="Order"
          value={state.aorder}
          onChange={(e) => filter({ aorder: e.target.value })}
          options={[
            { value: 'desc', label: 'Newest first' },
            { value: 'asc', label: 'Oldest first' },
          ]}
        />
      </FilterPanel>
      <div className={cn('p-5 transition-opacity', list.isFetching && list.data && 'opacity-60')}>
        {invalidRange ? (
          <p role="alert" className="py-6 text-center text-sm text-danger">
            The start date must be on or before the end date.
          </p>
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : !list.data ? (
          <LoadingState rows={6} />
        ) : list.data.data.length === 0 ? (
          <EmptyState icon={<Activity />} title="No activity found" description={activeFilters ? 'Try widening the date range or clearing filters.' : 'Actions will appear here as they happen.'} />
        ) : (
          <ActivityTimeline entries={list.data.data} />
        )}
      </div>
      {list.data && list.data.meta.total > 0 && !invalidRange && <Pagination meta={list.data.meta} onPageChange={(page) => update({ apage: String(page) }, false)} label="events" />}
    </section>
  );
}
