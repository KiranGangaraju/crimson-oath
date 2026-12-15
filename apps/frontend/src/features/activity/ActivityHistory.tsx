'use client';

import { Activity } from 'lucide-react';
import type { ActivityEntry, SortOrder } from '@vellum/shared';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { FilterPanel } from '@/components/data-display/FilterPanel';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ActivityTimeline } from '@/components/data-display/ActivityTimeline';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { DatePicker } from '@/components/ui/DatePicker';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { useAuth } from '@/features/auth/AuthProvider';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';

const DEFAULTS = { category: '', from: '', to: '', sortOrder: 'desc', page: '1' };
const CATEGORIES = [
  { value: 'auth', label: 'Sign-ins & security' },
  { value: 'profile', label: 'Profile' },
  { value: 'document', label: 'Documents' },
  { value: 'category', label: 'Categories' },
  { value: 'user', label: 'People' },
  { value: 'role', label: 'Roles' },
];

export function ActivityHistory() {
  const { can } = useAuth();
  const [state, update] = useQueryState(DEFAULTS);
  const invalidRange = Boolean(state.from && state.to && state.from > state.to);
  const query = { ...state, pageSize: 25 };
  const list = useApiQuery(invalidRange ? null : `activity:list:${JSON.stringify(query)}`, (signal) => api.list<ActivityEntry>('/activity', { query, signal }));
  const activeFilters = [state.category, state.from, state.to].filter(Boolean).length;

  return (
    <PageContainer width="narrow">
      <PageHeader kanji="活動" kanjiMeaning="Activity"
        eyebrow="Audit"
        title="Activity"
        description={can('activity.read') ? 'Every recorded action across the workspace.' : 'Your own sign-ins, uploads and changes.'}
      />
      <section className="glow-frame rounded-xl border border-line bg-surface shadow-card">
        <FilterPanel activeCount={activeFilters} onClear={() => update({ category: '', from: '', to: '' })}>
          <Select aria-label="Type of activity" value={state.category} onChange={(e) => update({ category: e.target.value })} placeholder="All activity" options={CATEGORIES} />
          <label className="flex items-center gap-2 text-[13px] text-ink-3">
            From
            <DatePicker value={state.from} max={state.to || undefined} onChange={(e) => update({ from: e.target.value })} aria-label="From date" invalid={invalidRange} />
          </label>
          <label className="flex items-center gap-2 text-[13px] text-ink-3">
            To
            <DatePicker value={state.to} min={state.from || undefined} onChange={(e) => update({ to: e.target.value })} aria-label="To date" invalid={invalidRange} />
          </label>
          <Select aria-label="Order" value={state.sortOrder} onChange={(e) => update({ sortOrder: e.target.value as SortOrder })} options={[{ value: 'desc', label: 'Newest first' }, { value: 'asc', label: 'Oldest first' }]} />
        </FilterPanel>
        <div className={cn('p-5 transition-opacity', list.isFetching && list.data && 'opacity-60')}>
          {invalidRange ? (
            <p role="alert" className="py-6 text-center text-sm text-danger">The start date must be on or before the end date.</p>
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
        {list.data && list.data.meta.total > 0 && !invalidRange && <Pagination meta={list.data.meta} onPageChange={(page) => update({ page: String(page) }, false)} label="events" />}
      </section>
    </PageContainer>
  );
}
