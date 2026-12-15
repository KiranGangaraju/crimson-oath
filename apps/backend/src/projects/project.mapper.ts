import {
  PROJECT_ROLES,
  TASK_STATUSES,
  taskKey,
  type AccentColor,
  type ProjectMember,
  type ProjectRef,
  type TaskCounts,
  type TaskSummary,
} from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { toUserRef, userRefSelect } from '../users/user.mapper';

export const memberInclude = {
  user: { select: userRefSelect },
} satisfies Prisma.ProjectMemberInclude;

export type MemberRecord = Prisma.ProjectMemberGetPayload<{ include: typeof memberInclude }>;

export const projectRefSelect = { id: true, key: true, name: true, color: true } satisfies Prisma.ProjectSelect;

export const taskSummaryInclude = {
  assignee: { select: userRefSelect },
  reporter: { select: userRefSelect },
  project: { select: projectRefSelect },
  _count: { select: { comments: true } },
} satisfies Prisma.TaskInclude;

export type TaskSummaryRecord = Prisma.TaskGetPayload<{ include: typeof taskSummaryInclude }>;

export function emptyCounts(): TaskCounts {
  return Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as TaskCounts;
}

export function progressOf(counts: TaskCounts): { total: number; progress: number } {
  const total = TASK_STATUSES.reduce((sum, s) => sum + counts[s], 0);
  return { total, progress: total === 0 ? 0 : Math.round((counts.DONE / total) * 100) };
}

const roleRank = (role: string) => PROJECT_ROLES.indexOf(role as (typeof PROJECT_ROLES)[number]);

/** Owners first, then editors, then viewers; earliest joiners first within a role. */
export function sortMembers<T extends { role: string; createdAt: Date }>(members: T[]): T[] {
  return [...members].sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.createdAt.getTime() - b.createdAt.getTime());
}

export function toMember(record: MemberRecord): ProjectMember {
  return { user: toUserRef(record.user), role: record.role, joinedAt: record.createdAt.toISOString() };
}

export function toProjectRef(project: { id: string; key: string; name: string; color: string }): ProjectRef {
  return { id: project.id, key: project.key, name: project.name, color: project.color as AccentColor };
}

/** Date-only column (YYYY-MM-DD) to its string form. */
export const isoDate = (value: Date | null): string | null => value?.toISOString().slice(0, 10) ?? null;

/** YYYY-MM-DD to the UTC midnight Date Prisma stores in a @db.Date column. */
export const parseDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

export function toTaskSummary(row: TaskSummaryRecord): TaskSummary {
  return {
    id: row.id,
    projectId: row.projectId,
    number: row.number,
    key: taskKey(row.project.key, row.number),
    title: row.title,
    status: row.status,
    priority: row.priority,
    position: row.position,
    labels: row.labels,
    dueDate: isoDate(row.dueDate),
    assignee: row.assignee ? toUserRef(row.assignee) : null,
    reporter: toUserRef(row.reporter),
    commentCount: row._count.comments,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
