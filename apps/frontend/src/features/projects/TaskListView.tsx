'use client';

import { ListTodo } from 'lucide-react';
import type { SortOrder, TaskSummary } from '@vellum/shared';
import { DataTable, type Column } from '@/components/data-display/DataTable';
import { EmptyState } from '@/components/data-display/EmptyState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { Avatar } from '@/components/ui/Avatar';
import { Pagination } from '@/components/ui/Pagination';
import { useApiQuery } from '@/hooks/useApiQuery';
import { api } from '@/lib/api/client';
import { formatRelative } from '@/lib/format';
import { projectKeys } from './api';
import { DueBadge, PriorityIcon, StatusPill } from './visuals';

export interface ListState {
  sortBy: string;
  sortOrder: string;
  page: string;
}

/** Paginated, sortable table of a project's tasks; shares the board's filters. */
export function TaskListView({
  projectId,
  filters,
  list,
  onListChange,
  onOpenTask,
}: {
  projectId: string;
  filters: Record<string, string>;
  list: ListState;
  onListChange: (changes: Partial<ListState>, resetPage?: boolean) => void;
  onOpenTask: (id: string) => void;
}) {
  const query = { ...filters, sortBy: list.sortBy, sortOrder: list.sortOrder, page: list.page, pageSize: 20 };
  const tasks = useApiQuery(projectKeys.tasks(projectId, query), (signal) => api.list<TaskSummary>(`/projects/${projectId}/tasks`, { query, signal }));

  const columns: Column<TaskSummary>[] = [
    {
      key: 'number',
      header: 'Task',
      sortable: true,
      cell: (t) => (
        <button type="button" onClick={() => onOpenTask(t.id)} className="group flex min-w-0 items-center gap-3 text-left">
          <span className="font-mono text-xs font-semibold tracking-wider text-ink-3">{t.key}</span>
          <span className="max-w-md truncate font-medium group-hover:text-accent-text">{t.title}</span>
        </button>
      ),
    },
    { key: 'status', header: 'Status', sortable: true, cell: (t) => <StatusPill status={t.status} /> },
    { key: 'priority', header: 'Priority', sortable: true, cell: (t) => <PriorityIcon priority={t.priority} withLabel />, hideBelow: 'md' },
    {
      key: 'assignee',
      header: 'Assignee',
      hideBelow: 'lg',
      cell: (t) =>
        t.assignee ? (
          <span className="flex items-center gap-2">
            <Avatar name={t.assignee.fullName} src={t.assignee.avatarUrl} size="xs" />
            <span className="truncate">{t.assignee.fullName}</span>
          </span>
        ) : (
          <span className="text-ink-3">Unassigned</span>
        ),
    },
    { key: 'dueDate', header: 'Due', sortable: true, cell: (t) => <DueBadge dueDate={t.dueDate} status={t.status} compact />, hideBelow: 'md' },
    { key: 'updatedAt', header: 'Updated', sortable: true, align: 'right', cell: (t) => <span className="tabular text-ink-2">{formatRelative(t.updatedAt)}</span>, hideBelow: 'xl' },
  ];

  return (
    <section className="glow-frame rounded-xl border border-line bg-surface shadow-card">
      {tasks.error ? (
        <ErrorState error={tasks.error} onRetry={tasks.refetch} />
      ) : (
        <DataTable
          caption="Tasks"
          columns={columns}
          rows={tasks.data?.data}
          rowKey={(t) => t.id}
          loading={tasks.isLoading}
          refreshing={tasks.isFetching}
          sort={{ by: list.sortBy, order: list.sortOrder as SortOrder }}
          onSort={(sortBy, sortOrder) => onListChange({ sortBy, sortOrder })}
          mobileCard={(t) => (
            <button type="button" onClick={() => onOpenTask(t.id)} className="flex w-full flex-col gap-2 px-4 py-3 text-left">
              <span className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-ink-3">{t.key}</span>
                <PriorityIcon priority={t.priority} />
                <span className="ml-auto"><StatusPill status={t.status} /></span>
              </span>
              <span className="font-medium">{t.title}</span>
              <DueBadge dueDate={t.dueDate} status={t.status} compact />
            </button>
          )}
          empty={<EmptyState icon={<ListTodo />} title="No tasks here" description="Adjust the filters, or add a task from the board." />}
        />
      )}
      {tasks.data && tasks.data.meta.total > 0 && (
        <div className="border-t border-line px-4 py-3">
          <Pagination meta={tasks.data.meta} onPageChange={(page) => onListChange({ page: String(page) }, false)} label="tasks" />
        </div>
      )}
    </section>
  );
}
