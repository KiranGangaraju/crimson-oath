import { render, screen } from '@testing-library/react';
import type { ProjectBoard, TaskStatus, TaskSummary } from '@vellum/shared';
import { planMove, replaceTask } from '@/features/projects/board-utils';
import { PriorityIcon, ProgressRing } from '@/features/projects/visuals';

const task = (id: string, status: TaskStatus): TaskSummary => ({
  id,
  projectId: 'p',
  number: 1,
  key: `P-${id}`,
  title: id,
  status,
  priority: 'MEDIUM',
  position: 0,
  labels: [],
  dueDate: null,
  assignee: null,
  reporter: { id: 'u', fullName: 'U', email: 'u@x.io', avatarUrl: null },
  commentCount: 0,
  completedAt: null,
  createdAt: '',
  updatedAt: '',
});

const board: ProjectBoard = {
  projectId: 'p',
  filtered: false,
  columns: [
    { status: 'TODO', tasks: [task('a', 'TODO'), task('b', 'TODO'), task('c', 'TODO')] },
    { status: 'IN_PROGRESS', tasks: [task('d', 'IN_PROGRESS')] },
    { status: 'IN_REVIEW', tasks: [] },
    { status: 'DONE', tasks: [] },
  ],
};
const ids = (b: ProjectBoard, status: TaskStatus) => b.columns.find((c) => c.status === status)!.tasks.map((t) => t.id);

describe('board move planning', () => {
  it('reorders within a column and reports neighbours', () => {
    const plan = planMove(board, 'c', 'TODO', 0)!;
    expect(ids(plan.board, 'TODO')).toEqual(['c', 'a', 'b']);
    expect(plan).toMatchObject({ from: 'TODO', afterId: undefined, beforeId: 'a' });
  });

  it('moves across columns and clamps the index', () => {
    const plan = planMove(board, 'a', 'IN_PROGRESS', 99)!;
    expect(ids(plan.board, 'TODO')).toEqual(['b', 'c']);
    expect(ids(plan.board, 'IN_PROGRESS')).toEqual(['d', 'a']);
    expect(plan.board.columns[1]!.tasks[1]!.status).toBe('IN_PROGRESS');
    expect(plan).toMatchObject({ afterId: 'd', beforeId: undefined });
  });

  it('returns null for no-op moves and unknown tasks', () => {
    expect(planMove(board, 'b', 'TODO', 1)).toBeNull();
    expect(planMove(board, 'zzz', 'DONE', 0)).toBeNull();
  });

  it('replaces a task with the server copy in place', () => {
    const next = replaceTask(board, { ...task('b', 'TODO'), position: 42 });
    expect(next.columns[0]!.tasks[1]!.position).toBe(42);
  });
});

describe('project visuals', () => {
  it('announces progress and priority to assistive technology', () => {
    render(
      <>
        <ProgressRing value={140} label="Progress" />
        <PriorityIcon priority="URGENT" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Progress: 100%' })).toBeInTheDocument();
    expect(screen.getByText('Urgent priority')).toBeInTheDocument();
  });
});
