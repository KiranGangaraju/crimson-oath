'use client';

import { ArrowDown, ArrowUp, CornerDownRight, MessageSquare, MoreHorizontal, Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from 'react';
import { PROJECT_LIMITS, TASK_STATUSES, TASK_STATUS_LABELS, type ProjectBoard, type TaskStatus, type TaskSummary } from '@vellum/shared';
import { useToast } from '@/components/feedback/Toast';
import { Avatar } from '@/components/ui/Avatar';
import { Dropdown, type DropdownItem } from '@/components/ui/Dropdown';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { invalidateQueries, setQueryData } from '@/hooks/useApiQuery';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { createTask, moveTask, PROJECTS_KEY, projectKeys, RELATED_KEYS } from './api';
import { findTask, planMove, replaceTask } from './board-utils';
import { TONE } from './tones';
import { DueBadge, PriorityIcon, STATUS_TONE, StatusIcon } from './visuals';

interface BoardProps {
  projectId: string;
  board: ProjectBoard;
  boardKey: string;
  canEdit: boolean;
  onOpenTask: (taskId: string) => void;
}

/** Refreshes everything that summarises a project's tasks, except the board itself (updated in place). */
function refreshAfterTaskChange(projectId: string) {
  invalidateQueries(projectKeys.detail(projectId), `${PROJECTS_KEY}:tasks:${projectId}`, `${PROJECTS_KEY}:list`, ...RELATED_KEYS);
}

// ─── Card ────────────────────────────────────────────────────────────────────

function TaskCard({
  task,
  canEdit,
  dragging,
  index,
  columnSize,
  instructionsId,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd,
}: {
  task: TaskSummary;
  canEdit: boolean;
  dragging: boolean;
  index: number;
  columnSize: number;
  instructionsId: string;
  onOpen: () => void;
  onMove: (status: TaskStatus, index: number) => void;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}) {
  const statusIndex = TASK_STATUSES.indexOf(task.status);
  const items: DropdownItem[] = [
    { label: 'Open details', icon: <CornerDownRight />, onSelect: onOpen },
    ...(canEdit
      ? [
          { label: 'Move up', icon: <ArrowUp />, onSelect: () => onMove(task.status, index - 1), disabled: index === 0 },
          { label: 'Move down', icon: <ArrowDown />, onSelect: () => onMove(task.status, index + 1), disabled: index >= columnSize - 1 },
          ...TASK_STATUSES.filter((s) => s !== task.status).map((s) => ({
            label: `Move to ${TASK_STATUS_LABELS[s]}`,
            icon: <StatusIcon status={s} />,
            onSelect: () => onMove(s, Number.MAX_SAFE_INTEGER),
          })),
        ]
      : []),
  ];

  // Keyboard alternative to dragging: Alt+↑/↓ reorders, Alt+←/→ changes column.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!canEdit || !e.altKey) return;
    const moves: Record<string, () => void> = {
      ArrowUp: () => index > 0 && onMove(task.status, index - 1),
      ArrowDown: () => index < columnSize - 1 && onMove(task.status, index + 1),
      ArrowLeft: () => statusIndex > 0 && onMove(TASK_STATUSES[statusIndex - 1]!, Number.MAX_SAFE_INTEGER),
      ArrowRight: () => statusIndex < TASK_STATUSES.length - 1 && onMove(TASK_STATUSES[statusIndex + 1]!, Number.MAX_SAFE_INTEGER),
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    move();
  };

  return (
    <article
      data-task-id={task.id}
      draggable={canEdit}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      className={cn(
        'group/card relative animate-rise rounded-lg border border-line bg-surface p-3 shadow-card transition-[transform,box-shadow,opacity,border-color] duration-200 ease-out-soft',
        'hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop focus-within:border-accent/50',
        canEdit && 'cursor-grab active:cursor-grabbing',
        dragging && 'scale-[0.98] opacity-40',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-ink-3">{task.key}</span>
        <PriorityIcon priority={task.priority} />
        <span className="ml-auto relative z-10 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/card:opacity-100 sm:group-focus-within/card:opacity-100 sm:has-[[aria-expanded=true]]:opacity-100">
          <Dropdown label={`Actions for ${task.key}`} trigger={<MoreHorizontal className="m-1 size-4" aria-hidden />} items={items} />
        </span>
      </div>
      <h3 className="mt-1.5 text-[14px] leading-5 font-medium">
        <button
          type="button"
          onClick={onOpen}
          onKeyDown={onKeyDown}
          aria-describedby={canEdit ? instructionsId : undefined}
          className={cn('line-clamp-3 rounded-xs text-left outline-none after:absolute after:inset-0 after:rounded-lg after:content-[""] focus-visible:after:ring-2 focus-visible:after:ring-focus', task.status === 'DONE' && 'text-ink-2 line-through decoration-ink-3/60')}
        >
          {task.title}
        </button>
      </h3>
      {task.labels.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label="Labels">
          {task.labels.map((l) => (
            <li key={l} className="rounded-sm bg-accent-soft px-2 py-px text-[11px] font-medium text-accent-text">{l}</li>
          ))}
        </ul>
      )}
      {(task.dueDate || task.commentCount > 0 || task.assignee) && (
        <div className="mt-3 flex items-center gap-2">
          <DueBadge dueDate={task.dueDate} status={task.status} compact />
          {task.commentCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-ink-3" title={`${task.commentCount} comments`}>
              <MessageSquare className="size-3.5" aria-hidden />
              <span className="tabular">{task.commentCount}</span>
              <span className="sr-only">comments</span>
            </span>
          )}
          {task.assignee && (
            <span className="ml-auto" title={`Assigned to ${task.assignee.fullName}`}>
              <Avatar name={task.assignee.fullName} src={task.assignee.avatarUrl} size="xs" />
              <span className="sr-only">Assigned to {task.assignee.fullName}</span>
            </span>
          )}
        </div>
      )}
    </article>
  );
}

// ─── Quick add ───────────────────────────────────────────────────────────────

function QuickAdd({ projectId, status, onCreated }: { projectId: string; status: TaskStatus; onCreated: (title: string) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (!value || pending) return;
    setPending(true);
    try {
      await createTask(projectId, { title: value, status });
      setTitle('');
      onCreated(value);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-3 py-2 text-[13px] font-medium text-ink-3 transition-colors hover:border-accent/60 hover:bg-accent-soft hover:text-accent-text"
      >
        <Plus className="size-4" aria-hidden />
        Add task
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="animate-pop space-y-2">
      <Input
        autoFocus
        aria-label={`New task in ${TASK_STATUS_LABELS[status]}`}
        placeholder="What needs doing?"
        value={title}
        maxLength={PROJECT_LIMITS.taskTitleMax}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setOpen(false);
            setTitle('');
          }
        }}
        trailing={pending ? <Spinner className="mr-2 size-4" /> : undefined}
      />
      <div className="flex items-center gap-1.5">
        <button type="submit" disabled={!title.trim() || pending} className="blade-sm h-8 bg-accent-gradient px-3.5 text-[13px] font-semibold text-white shadow-glow transition disabled:opacity-50">
          Add
        </button>
        <button type="button" onClick={() => { setOpen(false); setTitle(''); }} className="rounded-sm p-1.5 text-ink-3 hover:bg-sunken hover:text-ink" aria-label="Cancel">
          <X className="size-4" aria-hidden />
        </button>
        <span className="ml-auto text-[11px] text-ink-3">Enter to add · Esc to close</span>
      </div>
    </form>
  );
}

// ─── Board ───────────────────────────────────────────────────────────────────

export function KanbanBoard({ projectId, board, boardKey, canEdit, onOpenTask }: BoardProps) {
  const toast = useToast();
  const instructionsId = useId();
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ status: TaskStatus; index: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const latest = useRef(board);
  useEffect(() => {
    latest.current = board;
  });

  const move = async (taskId: string, status: TaskStatus, index: number) => {
    const previous = latest.current;
    const plan = planMove(previous, taskId, status, index);
    if (!plan) return;
    const task = findTask(previous, taskId)?.task;
    latest.current = plan.board;
    setQueryData(boardKey, plan.board);
    const position = plan.board.columns.find((c) => c.status === status)!.tasks.findIndex((t) => t.id === taskId) + 1;
    setAnnouncement(`${task?.key ?? 'Task'} moved to ${TASK_STATUS_LABELS[status]}, position ${position}`);
    try {
      const saved = await moveTask(taskId, { status, afterId: plan.afterId, beforeId: plan.beforeId });
      setQueryData(boardKey, replaceTask(latest.current, saved));
      refreshAfterTaskChange(projectId);
      invalidateQueries(projectKeys.task(taskId));
    } catch (error) {
      latest.current = previous;
      setQueryData(boardKey, previous);
      setAnnouncement(`Could not move ${task?.key ?? 'the task'}`);
      toast.error(errorMessage(error));
      invalidateQueries(boardKey);
    }
  };

  const onDragOver = (e: DragEvent<HTMLElement>, status: TaskStatus) => {
    if (!dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const cards = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-task-id]')].filter((el) => el.dataset.taskId !== dragId);
    let index = cards.findIndex((el) => {
      const rect = el.getBoundingClientRect();
      return e.clientY < rect.top + rect.height / 2;
    });
    if (index < 0) index = cards.length;
    if (drop?.status !== status || drop.index !== index) setDrop({ status, index });
  };

  const onDrop = (e: DragEvent<HTMLElement>, status: TaskStatus) => {
    e.preventDefault();
    const id = dragId ?? e.dataTransfer.getData('text/plain');
    const index = drop?.status === status ? drop.index : Number.MAX_SAFE_INTEGER;
    setDragId(null);
    setDrop(null);
    if (id) void move(id, status, index);
  };

  const endDrag = () => {
    setDragId(null);
    setDrop(null);
  };

  const indicator = <div className="h-1 animate-fade-in rounded-sm bg-accent-gradient shadow-glow" />;

  return (
    <div>
      <p id={instructionsId} className="sr-only">
        Press Alt with the arrow keys to move this task: up and down within the column, left and right between columns. The actions menu offers the same moves.
      </p>
      <p aria-live="polite" className="sr-only">{announcement}</p>
      <div className="grid snap-x auto-cols-[minmax(16.5rem,1fr)] grid-flow-col gap-4 overflow-x-auto pb-4 lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-4 lg:overflow-visible">
        {board.columns.map((column) => {
          const tone = TONE[STATUS_TONE[column.status]];
          const isTarget = drop !== null && drop.status === column.status;
          const rest = column.tasks.filter((t) => t.id !== dragId);
          const dropBefore = isTarget ? rest[drop.index]?.id : undefined;
          return (
            <section
              key={column.status}
              aria-labelledby={`${instructionsId}-${column.status}`}
              onDragOver={(e) => onDragOver(e, column.status)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null) && isTarget) setDrop(null);
              }}
              onDrop={(e) => onDrop(e, column.status)}
              className={cn(
                'relative flex min-h-64 snap-start flex-col rounded-xl border border-line bg-surface-2 shadow-card transition-[box-shadow,background-color] duration-200',
                isTarget && 'bg-accent-soft shadow-glow',
              )}
            >
              <span aria-hidden className={cn('absolute inset-x-4 top-0 h-0.5 rounded-b-full', tone.bg)} />
              <header className="flex items-center gap-2 px-4 pt-4 pb-3">
                <StatusIcon status={column.status} />
                <h2 id={`${instructionsId}-${column.status}`} className="slash-underline pb-1 font-display text-[15px] font-bold tracking-wide uppercase">
                  {TASK_STATUS_LABELS[column.status]}
                </h2>
                <span className={cn('tabular ml-auto rounded-sm px-2 py-0.5 text-xs font-bold', tone.soft, tone.text)}>{column.tasks.length}</span>
              </header>
              <ul className="flex flex-1 flex-col gap-2.5 px-3 pb-3">
                {column.tasks.map((task, i) => {
                  return [
                    dropBefore === task.id ? <li key={`drop-${task.id}`} aria-hidden>{indicator}</li> : null,
                    <li key={task.id}>
                      <TaskCard
                        task={task}
                        canEdit={canEdit}
                        dragging={dragId === task.id}
                        index={i}
                        columnSize={column.tasks.length}
                        instructionsId={instructionsId}
                        onOpen={() => onOpenTask(task.id)}
                        onMove={(status, index) => void move(task.id, status, index)}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', task.id);
                          e.dataTransfer.effectAllowed = 'move';
                          setDragId(task.id);
                        }}
                        onDragEnd={endDrag}
                      />
                    </li>,
                  ];
                })}
                {isTarget && drop.index >= rest.length && <li aria-hidden>{indicator}</li>}
                {column.tasks.length === 0 && !isTarget && (
                  <li className="halftone flex flex-1 items-center justify-center rounded-lg border border-dashed border-line px-3 py-8 text-center text-[13px] text-ink-3">
                    {canEdit ? 'Drop a task here' : 'Nothing here yet'}
                  </li>
                )}
              </ul>
              {canEdit && (
                <div className="px-3 pb-3">
                  <QuickAdd
                    projectId={projectId}
                    status={column.status}
                    onCreated={(title) => {
                      setAnnouncement(`Added “${title}” to ${TASK_STATUS_LABELS[column.status]}`);
                      invalidateQueries(`${PROJECTS_KEY}:board:${projectId}`);
                      refreshAfterTaskChange(projectId);
                    }}
                  />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
