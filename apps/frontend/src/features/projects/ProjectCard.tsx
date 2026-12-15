import { Archive, ListChecks } from 'lucide-react';
import Link from 'next/link';
import { TASK_STATUSES, TASK_STATUS_LABELS, type ProjectSummary } from '@vellum/shared';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';
import { TONE } from './tones';
import { AvatarStack, ProgressRing, STATUS_TONE } from './visuals';

export function KeyBadge({ projectKey, tone, className }: { projectKey: string; tone: ProjectSummary['color']; className?: string }) {
  return <span className={cn('blade-sm inline-flex h-6 items-center px-2 font-mono text-[11px] font-bold tracking-[0.14em] text-white shadow-card', TONE[tone].bg, className)}>{projectKey}</span>;
}

export function ArchivedBadge() {
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-sm border border-line bg-sunken px-2 text-xs font-medium text-ink-3">
      <Archive className="size-3" aria-hidden />
      Archived
    </span>
  );
}

/** Segmented bar of task counts per status, in the status tones. */
export function StatusBar({ project }: { project: Pick<ProjectSummary, 'taskCounts' | 'taskTotal'> }) {
  if (project.taskTotal === 0) return <div className="h-1.5 rounded-sm bg-sunken" aria-hidden />;
  return (
    <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-sm bg-sunken" aria-hidden>
      {TASK_STATUSES.map((s) =>
        project.taskCounts[s] > 0 ? <span key={s} className={cn('h-full transition-[width] duration-700', TONE[STATUS_TONE[s]].bg)} style={{ width: `${(project.taskCounts[s] / project.taskTotal) * 100}%` }} /> : null,
      )}
    </div>
  );
}

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const tone = TONE[project.color];
  const open = project.taskTotal - project.taskCounts.DONE;
  return (
    <article
      className={cn(
        'glow-frame group relative flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface p-5 pt-6 shadow-card transition-[transform,box-shadow] duration-300 ease-out-soft hover:-translate-y-1 hover:shadow-pop focus-within:-translate-y-1 focus-within:shadow-pop',
        project.status === 'ARCHIVED' && 'opacity-80 saturate-50',
      )}
    >
      <span aria-hidden className={cn('absolute inset-x-0 top-0 h-1.5', tone.bg)} />
      <span aria-hidden className={cn('absolute -top-16 -right-16 size-40 rounded-sm opacity-60 blur-3xl transition-transform duration-500 group-hover:scale-125', tone.soft)} />
      <span aria-hidden className="halftone absolute right-0 bottom-0 h-20 w-28 opacity-40 [mask-image:linear-gradient(135deg,transparent,black)]" />

      <header className="relative flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <KeyBadge projectKey={project.key} tone={project.color} />
            {project.status === 'ARCHIVED' && <ArchivedBadge />}
            {project.myRole && project.myRole !== 'EDITOR' && <span className="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">{project.myRole.toLowerCase()}</span>}
          </div>
          <h2 className="slash-underline pb-1.5 font-display text-lg leading-snug font-bold tracking-tight uppercase">
            <Link href={`/projects/${project.id}`} className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] group-hover:text-accent-text focus-visible:text-accent-text">
              {project.name}
            </Link>
          </h2>
        </div>
        <ProgressRing value={project.progress} tone={project.color} label={`${project.name} progress`} />
      </header>

      <p className="relative mt-2 line-clamp-2 min-h-10 text-[13px] leading-5 text-ink-2">{project.description ?? <span className="text-ink-3 italic">No description yet</span>}</p>

      <div className="relative mt-4 space-y-2">
        <StatusBar project={project} />
        <dl className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-3">
          {TASK_STATUSES.map((s) => (
            <div key={s} className="flex items-center gap-1">
              <span aria-hidden className={cn('size-1.5 rounded-sm', TONE[STATUS_TONE[s]].bg)} />
              <dt>{TASK_STATUS_LABELS[s]}</dt>
              <dd className="tabular font-semibold text-ink-2">{project.taskCounts[s]}</dd>
            </div>
          ))}
        </dl>
      </div>

      <footer className="relative mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
        <AvatarStack users={project.members.map((m) => m.user)} total={project.memberCount} />
        <div className="text-right text-[12px] text-ink-3">
          <p className="flex items-center justify-end gap-1 font-medium text-ink-2">
            <ListChecks className="size-3.5" aria-hidden />
            <span className="tabular">{open}</span> open
          </p>
          <p>Updated {formatRelative(project.updatedAt)}</p>
        </div>
      </footer>
    </article>
  );
}

export function ProjectCardSkeleton() {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-card" aria-hidden>
      <div className="flex items-start gap-4">
        <div className="flex-1 space-y-3">
          <Skeleton className="h-6 w-14 rounded-md" />
          <Skeleton className="h-5 w-3/4" />
        </div>
        <Skeleton className="size-14 rounded-sm" />
      </div>
      <Skeleton className="mt-4 h-3.5 w-full" />
      <Skeleton className="mt-2 h-3.5 w-2/3" />
      <Skeleton className="mt-5 h-1.5 w-full rounded-sm" />
      <div className="mt-6 flex justify-between">
        <Skeleton className="h-8 w-24 rounded-sm" />
        <Skeleton className="h-8 w-20" />
      </div>
    </div>
  );
}
