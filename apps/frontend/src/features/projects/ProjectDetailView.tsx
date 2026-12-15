'use client';

import { CountUp } from '@/components/ui/CountUp';
import { Archive, ArchiveRestore, KanbanSquare, List, MoreHorizontal, Pencil, Trash2, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { PROJECT_ROLE_LABELS, TASK_PRIORITIES, TASK_PRIORITY_LABELS, TASK_STATUSES, TASK_STATUS_LABELS, type ProjectDetail } from '@vellum/shared';
import { ErrorState } from '@/components/data-display/ErrorState';
import { FilterPanel } from '@/components/data-display/FilterPanel';
import { LoadingState } from '@/components/data-display/LoadingState';
import { SearchBar } from '@/components/data-display/SearchBar';
import { Alert } from '@/components/feedback/Alert';
import { ConfirmationDialog } from '@/components/feedback/ConfirmationDialog';
import { DeleteConfirmation } from '@/components/feedback/DeleteConfirmation';
import { PageContainer } from '@/components/layout/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Dropdown } from '@/components/ui/Dropdown';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { RequirePermission } from '@/features/auth/RequirePermission';
import { useApiMutation } from '@/hooks/useApiMutation';
import { invalidateQueries, setQueryData, useApiQuery } from '@/hooks/useApiQuery';
import { useQueryState } from '@/hooks/useQueryState';
import { cn } from '@/lib/cn';
import { deleteProject, fetchBoard, fetchProject, PROJECTS_KEY, projectKeys, RELATED_KEYS, updateProject } from './api';
import { KanbanBoard } from './KanbanBoard';
import { ArchivedBadge, KeyBadge, StatusBar } from './ProjectCard';
import { EditProjectDialog, MembersDialog } from './ProjectDialogs';
import { TaskDrawer } from './TaskDrawer';
import { TaskListView } from './TaskListView';
import { TONE } from './tones';
import { AvatarStack, ProgressRing, STATUS_TONE, StatusIcon } from './visuals';

const DEFAULTS = { view: 'board', search: '', assignee: '', priority: '', label: '', task: '', sortBy: 'number', sortOrder: 'asc', page: '1' };
const FILTER_KEYS = ['assignee', 'priority', 'label'] as const;
type Dialog = 'edit' | 'members' | 'archive' | 'delete' | null;

function ProjectHero({ project }: { project: ProjectDetail }) {
  const tone = TONE[project.color];
  return (
    <section className="glow-frame relative mb-6 overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card sm:p-6">
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', tone.bg)} />
      <span aria-hidden className="speed-lines absolute inset-y-0 right-0 w-1/2 opacity-40" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center">
        <div className="flex items-center gap-5">
          <ProgressRing value={project.progress} tone={project.color} size={96} stroke={9} label="Project progress">
            <span className="text-center leading-none">
              <span className="tabular block font-display text-2xl font-black">{project.progress}%</span>
              <span className="text-[10px] font-semibold tracking-widest text-ink-3 uppercase">done</span>
            </span>
          </ProgressRing>
          <div className="space-y-2">
            <p className="text-[13px] text-ink-3">
              <CountUp value={project.taskCounts.DONE} className="font-display text-xl font-black text-ink" /> of <CountUp value={project.taskTotal} className="font-semibold text-ink-2" /> tasks complete
            </p>
            <AvatarStack users={project.members.map((m) => m.user)} total={project.memberCount} max={6} />
            {project.myRole && <p className="text-xs text-ink-3">You are {project.myRole === 'VIEWER' ? 'a' : 'an'} <span className="font-semibold text-ink-2">{PROJECT_ROLE_LABELS[project.myRole].toLowerCase()}</span></p>}
          </div>
        </div>
        <div className="flex-1 space-y-3 lg:pl-6">
          <StatusBar project={project} />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TASK_STATUSES.map((s) => (
              <div key={s} className="blade-sm border border-line bg-surface-2 px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                  <StatusIcon status={s} className="[&>svg]:size-3.5" />
                  {TASK_STATUS_LABELS[s]}
                </dt>
                <dd className={cn('tabular mt-1 font-display text-2xl font-black', TONE[STATUS_TONE[s]].text)}>
                  <CountUp value={project.taskCounts[s]} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function ProjectWorkspace({ project }: { project: ProjectDetail }) {
  const router = useRouter();
  const [state, update] = useQueryState(DEFAULTS);
  const [dialog, setDialog] = useState<Dialog>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  const filters = { assigneeId: state.assignee, priority: state.priority, label: state.label, search: state.search };
  const boardKey = projectKeys.board(project.id, filters);
  const board = useApiQuery(state.view === 'board' ? boardKey : null, (signal) => fetchBoard(project.id, filters, signal));
  const activeFilters = FILTER_KEYS.filter((k) => state[k] !== '').length;
  const archived = project.status === 'ARCHIVED';

  const archive = useApiMutation(
    useCallback(() => updateProject(project.id, { status: archived ? 'ACTIVE' : 'ARCHIVED' }), [project.id, archived]),
    {
      successMessage: archived ? 'Project restored' : 'Project archived',
      onSuccess: (updated) => {
        setQueryData(projectKeys.detail(project.id), updated);
        invalidateQueries(`${PROJECTS_KEY}:list`, `${PROJECTS_KEY}:board:${project.id}`, `${PROJECTS_KEY}:task`, ...RELATED_KEYS);
        setDialog(null);
      },
    },
  );
  const remove = useApiMutation(useCallback(() => deleteProject(project.id), [project.id]), {
    successMessage: `“${project.name}” deleted`,
    onSuccess: () => {
      invalidateQueries(PROJECTS_KEY, ...RELATED_KEYS);
      router.push('/projects');
    },
  });

  const openTask = useCallback((id: string) => update({ task: id }, false), [update]);
  const closeTask = useCallback(() => update({ task: '' }, false), [update]);

  const assigneeOptions = [
    { value: 'me', label: 'Assigned to me' },
    { value: 'none', label: 'Unassigned' },
    ...project.members.map((m) => ({ value: m.user.id, label: m.user.fullName })),
  ];

  return (
    <PageContainer>
      <PageHeader
        kanji="計画"
        kanjiMeaning="Plans"
        back={{ href: '/projects', label: 'All projects' }}
        eyebrow={`Project ${project.key}`}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {project.name}
            <KeyBadge projectKey={project.key} tone={project.color} className="h-7 text-xs" />
            {archived && <ArchivedBadge />}
          </span>
        }
        description={project.description ?? undefined}
        actions={
          project.canManage && (
            <>
              <Button variant="secondary" icon={<Users className="size-4" />} onClick={() => setDialog('members')}>Members</Button>
              <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setDialog('edit')}>Edit</Button>
              <Dropdown
                label="More project actions"
                trigger={<span className="flex size-10 items-center justify-center border border-line-strong bg-surface"><MoreHorizontal className="size-4" aria-hidden /></span>}
                items={[
                  { label: archived ? 'Unarchive project' : 'Archive project', icon: archived ? <ArchiveRestore /> : <Archive />, onSelect: () => setDialog('archive') },
                  { label: 'Delete project', icon: <Trash2 />, tone: 'danger', onSelect: () => setDialog('delete') },
                ]}
              />
            </>
          )
        }
      />

      <ProjectHero project={project} />

      {archived && (
        <Alert tone="warning" title="This project is archived" className="mb-6">
          The board is read-only. {project.canManage ? 'Unarchive it to make changes.' : 'Ask an owner to unarchive it.'}
        </Alert>
      )}

      <section className="glow-frame mb-5 rounded-xl border border-line bg-surface shadow-card">
        <FilterPanel
          activeCount={activeFilters}
          onClear={() => update({ assignee: '', priority: '', label: '' })}
          search={
            <>
              <div role="group" aria-label="View" className="flex shrink-0 border border-line-strong">
                {([['board', 'Board', KanbanSquare], ['list', 'List', List]] as const).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={state.view === value}
                    onClick={() => update({ view: value })}
                    className={cn('flex h-10 items-center gap-1.5 px-3 text-[13px] font-semibold tracking-wide uppercase transition-colors', state.view === value ? 'bg-accent-gradient text-white' : 'text-ink-2 hover:bg-accent-soft hover:text-ink')}
                  >
                    <Icon className="size-4" aria-hidden />
                    <span className="hidden sm:inline">{label}</span>
                    <span className="sr-only sm:hidden">{label}</span>
                  </button>
                ))}
              </div>
              <SearchBar value={state.search} onSearch={(search) => update({ search })} placeholder="Search tasks or MGD-12" label="Search tasks" />
            </>
          }
        >
          <Select aria-label="Assignee" value={state.assignee} onChange={(e) => update({ assignee: e.target.value })} placeholder="Anyone" options={assigneeOptions} />
          <Select aria-label="Priority" value={state.priority} onChange={(e) => update({ priority: e.target.value })} placeholder="Any priority" options={[...TASK_PRIORITIES].reverse().map((p) => ({ value: p, label: TASK_PRIORITY_LABELS[p] }))} />
          {project.labels.length > 0 && (
            <Select aria-label="Label" value={state.label} onChange={(e) => update({ label: e.target.value })} placeholder="Any label" options={project.labels.map((l) => ({ value: l, label: l }))} />
          )}
        </FilterPanel>
      </section>

      {state.view === 'list' ? (
        <TaskListView projectId={project.id} filters={filters} list={state} onListChange={update} onOpenTask={openTask} />
      ) : board.error ? (
        <section className="rounded-xl border border-line bg-surface shadow-card">
          <ErrorState error={board.error} onRetry={board.refetch} />
        </section>
      ) : !board.data ? (
        <div className="grid gap-4 lg:grid-cols-4" role="status" aria-label="Loading board">
          {TASK_STATUSES.map((s) => (
            <div key={s} className="space-y-3 rounded-xl border border-line bg-surface-2 p-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <div className={cn('transition-opacity', board.isFetching && 'opacity-70')}>
          <KanbanBoard projectId={project.id} board={board.data} boardKey={boardKey} canEdit={project.canEditTasks} onOpenTask={openTask} />
        </div>
      )}

      <TaskDrawer taskId={state.task || null} project={project} onClose={closeTask} />
      {dialog === 'edit' && <EditProjectDialog project={project} onClose={closeDialog} />}
      {dialog === 'members' && <MembersDialog project={project} onClose={closeDialog} />}
      <ConfirmationDialog
        open={dialog === 'archive'}
        title={archived ? 'Unarchive project?' : 'Archive project?'}
        description={archived ? 'The board becomes editable again for owners and editors.' : 'The project and its tasks become read-only. You can unarchive it at any time.'}
        confirmLabel={archived ? 'Unarchive' : 'Archive'}
        pending={archive.isPending}
        onCancel={closeDialog}
        onConfirm={() => void archive.run().catch(() => undefined)}
      />
      <DeleteConfirmation
        open={dialog === 'delete'}
        resource="project"
        name={project.name}
        consequence={`All ${project.taskTotal} task(s) and their comments will be deleted too. This cannot be undone.`}
        confirmText={project.key}
        pending={remove.isPending}
        onCancel={closeDialog}
        onConfirm={() => void remove.run().catch(() => undefined)}
      />
    </PageContainer>
  );
}

function ProjectLoader({ id }: { id: string }) {
  const detail = useApiQuery(projectKeys.detail(id), (signal) => fetchProject(id, signal));
  if (detail.error) {
    return (
      <PageContainer>
        <PageHeader kanji="計画" kanjiMeaning="Plans" back={{ href: '/projects', label: 'All projects' }} title="Project" />
        <section className="rounded-xl border border-line bg-surface shadow-card">
          <ErrorState error={detail.error} onRetry={detail.refetch} />
        </section>
      </PageContainer>
    );
  }
  if (!detail.data) return <LoadingState label="Loading project" />;
  return <ProjectWorkspace project={detail.data} />;
}

export function ProjectDetailView({ id }: { id: string }) {
  return (
    <RequirePermission permission="projects.read">
      <ProjectLoader id={id} />
    </RequirePermission>
  );
}
