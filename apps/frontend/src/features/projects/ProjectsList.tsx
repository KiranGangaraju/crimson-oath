'use client';

import { FolderKanban, Plus } from 'lucide-react';
import { useCallback } from 'react';
import type { ProjectSummary, SortOrder } from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { EmptyState } from '@/components/data-display/EmptyState';
import { FilterPanel } from '@/components/data-display/FilterPanel';
import { SearchBar } from '@/components/data-display/SearchBar';
import { SortControl } from '@/components/data-display/SortControl';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { useAuth } from '@/features/auth/AuthProvider';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { projectKeys } from './api';
import { ProjectCard, ProjectCardSkeleton } from './ProjectCard';
import { NewProjectDialog } from './ProjectDialogs';

const DEFAULTS = { search: '', status: 'ACTIVE', scope: 'all', sortBy: 'updatedAt', sortOrder: 'desc', page: '1', new: '' };
const PAGE_SIZE = 12;
const SORT_OPTIONS = [
  { value: 'updatedAt', label: 'Recently updated' },
  { value: 'createdAt', label: 'Date created' },
  { value: 'name', label: 'Name' },
];
const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ARCHIVED', label: 'Archived' },
  { value: 'any', label: 'Any status' },
];

function ProjectsGrid() {
  const { can } = useAuth();
  const [state, update] = useQueryState(DEFAULTS);
  const query = { search: state.search, status: state.status === 'any' ? '' : state.status, scope: state.scope, sortBy: state.sortBy, sortOrder: state.sortOrder, page: state.page, pageSize: PAGE_SIZE };
  const list = useApiQuery(projectKeys.list(query), (signal) => api.list<ProjectSummary>('/projects', { query, signal }));
  const activeFilters = (['status', 'scope'] as const).filter((k) => state[k] !== DEFAULTS[k]).length;
  const filtered = Boolean(state.search) || activeFilters > 0;
  const closeNew = useCallback(() => update({ new: '' }, false), [update]);
  const clear = () => update({ search: '', status: '', scope: '' });
  const canCreate = can('projects.create');
  const newButton = canCreate && (
    <Button icon={<Plus className="size-4" />} onClick={() => update({ new: '1' }, false)}>
      New project
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader
        kanji="計画"
        kanjiMeaning="Plans"
        eyebrow="Projects"
        title={<>Projects <span className="text-gradient">& tasks</span></>}
        description="Plan the work, share the board, and watch the front line advance."
        actions={newButton}
      />
      <section className="glow-frame mb-6 rounded-xl border border-line bg-surface shadow-card">
        <FilterPanel
          activeCount={activeFilters}
          onClear={() => update({ status: '', scope: '' })}
          search={<SearchBar value={state.search} onSearch={(search) => update({ search })} placeholder="Search by name or key" label="Search projects" />}
        >
          <Select aria-label="Status" value={state.status} onChange={(e) => update({ status: e.target.value })} options={STATUS_OPTIONS} />
          <Select
            aria-label="Scope"
            value={state.scope}
            onChange={(e) => update({ scope: e.target.value })}
            options={[
              { value: 'all', label: can('projects.manage') ? 'All projects' : 'All my projects' },
              { value: 'mine', label: 'Projects I belong to' },
            ]}
          />
          <SortControl options={SORT_OPTIONS} sortBy={state.sortBy} sortOrder={state.sortOrder as SortOrder} onChange={(sortBy, sortOrder) => update({ sortBy, sortOrder })} />
        </FilterPanel>
      </section>

      {list.error ? (
        <section className="rounded-xl border border-line bg-surface shadow-card">
          <ErrorState error={list.error} onRetry={list.refetch} />
        </section>
      ) : !list.data ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading projects">
          {Array.from({ length: 6 }, (_, i) => <ProjectCardSkeleton key={i} />)}
        </div>
      ) : list.data.data.length === 0 ? (
        <section className="glow-frame rounded-xl border border-line bg-surface shadow-card">
          {filtered ? (
            <EmptyState icon={<FolderKanban />} title="No projects match" description="Try another search, or clear the filters." action={<Button variant="secondary" onClick={clear}>Clear search and filters</Button>} />
          ) : (
            <EmptyState
              icon={<FolderKanban />}
              title="Every journey starts with a plan"
              description={canCreate ? 'Create your first project, pick a colour, and invite your crew.' : 'When someone adds you to a project, it will appear here.'}
              action={newButton}
            />
          )}
        </section>
      ) : (
        <>
          <ul className={cn('stagger grid gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3', list.isFetching && 'opacity-60')} aria-busy={list.isFetching || undefined}>
            {list.data.data.map((p) => (
              <li key={p.id}>
                <ProjectCard project={p} />
              </li>
            ))}
          </ul>
          {list.data.meta.totalPages > 1 && (
            <div className="mt-6 rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
              <Pagination meta={list.data.meta} onPageChange={(page) => update({ page: String(page) }, false)} label="projects" />
            </div>
          )}
        </>
      )}
      {canCreate && state.new === '1' && <NewProjectDialog onClose={closeNew} />}
    </PageContainer>
  );
}

export function ProjectsList() {
  return (
    <RequirePermission permission="projects.read">
      <ProjectsGrid />
    </RequirePermission>
  );
}
