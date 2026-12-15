import type { ProjectBoard, TaskStatus, TaskSummary } from '@vellum/shared';

export interface PlannedMove {
  board: ProjectBoard;
  from: TaskStatus;
  /** Neighbours in the destination column, as the API expects them. */
  afterId?: string;
  beforeId?: string;
}

export function findTask(board: ProjectBoard, taskId: string): { task: TaskSummary; status: TaskStatus; index: number } | null {
  for (const column of board.columns) {
    const index = column.tasks.findIndex((t) => t.id === taskId);
    if (index >= 0) return { task: column.tasks[index]!, status: column.status, index };
  }
  return null;
}

/**
 * Moves a task to `toIndex` in the `toStatus` column (index counted without the moving task) and returns the new
 * board plus the neighbours to send to the API. Returns null when nothing would change.
 */
export function planMove(board: ProjectBoard, taskId: string, toStatus: TaskStatus, toIndex: number): PlannedMove | null {
  const found = findTask(board, taskId);
  if (!found) return null;
  const target = board.columns.find((c) => c.status === toStatus);
  if (!target) return null;
  const remaining = target.tasks.filter((t) => t.id !== taskId);
  const index = Math.max(0, Math.min(toIndex, remaining.length));
  if (found.status === toStatus && found.index === index) return null;

  const moved: TaskSummary = { ...found.task, status: toStatus };
  const destination = [...remaining.slice(0, index), moved, ...remaining.slice(index)];
  return {
    from: found.status,
    afterId: destination[index - 1]?.id,
    beforeId: destination[index + 1]?.id,
    board: {
      ...board,
      columns: board.columns.map((column) => {
        if (column.status === toStatus) return { ...column, tasks: destination };
        if (column.status === found.status) return { ...column, tasks: column.tasks.filter((t) => t.id !== taskId) };
        return column;
      }),
    },
  };
}

/** Swaps in the server's copy of a task (e.g. its new position) without reordering. */
export function replaceTask(board: ProjectBoard, task: TaskSummary): ProjectBoard {
  return { ...board, columns: board.columns.map((c) => ({ ...c, tasks: c.tasks.map((t) => (t.id === task.id ? task : t)) })) };
}
