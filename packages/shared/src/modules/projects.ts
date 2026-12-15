/* API contracts (types + zod schemas) for the projects module. */
import { z } from 'zod';
import {
  ACCENT_COLORS,
  PROJECT_ROLES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type AccentColor,
  type ProjectRole,
  type ProjectStatus,
  type TaskPriority,
  type TaskStatus,
} from '../constants';
import type { UserRef } from '../types';
import { TAG_REGEX } from '../validation';

// ─── Limits and helpers ──────────────────────────────────────────────────────

export const PROJECT_LIMITS = {
  nameMin: 2,
  nameMax: 80,
  descriptionMax: 1000,
  keyMin: 2,
  keyMax: 6,
  membersMax: 50,
  taskTitleMax: 200,
  taskDescriptionMax: 5000,
  labelMax: 32,
  labelsMax: 10,
  commentMax: 4000,
  memberPreview: 5,
  boardMaxTasks: 1000,
  myTasksMax: 50,
} as const;

/** Project keys prefix task numbers (VEL-12): 2–6 uppercase ASCII letters. */
export const PROJECT_KEY_REGEX = /^[A-Z]{2,6}$/;

export function isValidProjectKey(value: string): boolean {
  return PROJECT_KEY_REGEX.test(value);
}

/**
 * Suggests a key from a project name: the initials of a multi-word name ("Vellum Launch Plan" → VLP), or the
 * first letters of a single word ("Atlas" → ATLA). Returns '' when the name has too few letters.
 */
export function suggestProjectKey(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  let key = words.length === 1 ? words[0]!.slice(0, 4) : words.map((w) => w[0]).join('');
  if (key.length < PROJECT_LIMITS.keyMin) key = words.join('').slice(0, 3);
  key = key.slice(0, PROJECT_LIMITS.keyMax).toUpperCase();
  return key.length >= PROJECT_LIMITS.keyMin ? key : '';
}

/** Display key for a task, e.g. VEL-12. */
export const taskKey = (projectKey: string, number: number) => `${projectKey}-${number}`;

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const PROJECT_ROLE_LABELS: Record<ProjectRole, string> = {
  OWNER: 'Owner',
  EDITOR: 'Editor',
  VIEWER: 'Viewer',
};

export const PROJECT_ROLE_DESCRIPTIONS: Record<ProjectRole, string> = {
  OWNER: 'Manages the project, its members and settings',
  EDITOR: 'Creates, edits and moves tasks',
  VIEWER: 'Read-only access to the board',
};

export const PROJECT_SORT_FIELDS = ['name', 'updatedAt', 'createdAt'] as const;
export type ProjectSortField = (typeof PROJECT_SORT_FIELDS)[number];

export const PROJECT_SCOPES = ['all', 'mine'] as const;
export type ProjectScope = (typeof PROJECT_SCOPES)[number];

export const TASK_SORT_FIELDS = ['createdAt', 'updatedAt', 'dueDate', 'priority', 'number', 'title', 'status'] as const;
export type TaskSortField = (typeof TASK_SORT_FIELDS)[number];

/** Number of days before the due date at which a task counts as "due soon". */
export const TASK_DUE_SOON_DAYS = 3;

export type DueState = 'overdue' | 'due-soon' | 'upcoming' | 'none' | 'done';

/** Classifies a task's due date (YYYY-MM-DD) relative to `today` (YYYY-MM-DD, local calendar date). */
export function dueState(dueDate: string | null, status: TaskStatus, today: string): DueState {
  if (status === 'DONE') return 'done';
  if (!dueDate) return 'none';
  if (dueDate < today) return 'overdue';
  const soon = new Date(`${today}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + TASK_DUE_SOON_DAYS);
  return dueDate <= soon.toISOString().slice(0, 10) ? 'due-soon' : 'upcoming';
}

// ─── Types ───────────────────────────────────────────────────────────────────

export type TaskCounts = Record<TaskStatus, number>;

export interface ProjectRef {
  id: string;
  key: string;
  name: string;
  color: AccentColor;
}

export interface ProjectMember {
  user: UserRef;
  role: ProjectRole;
  joinedAt: string;
}

export interface ProjectSummary extends ProjectRef {
  description: string | null;
  status: ProjectStatus;
  owner: UserRef;
  /** The caller's role in the project; null when they only see it through projects.manage. */
  myRole: ProjectRole | null;
  /** Can edit settings and members, archive and delete (OWNER or projects.manage). */
  canManage: boolean;
  /** Can create, edit, move and comment on tasks (OWNER/EDITOR or projects.manage) on an active project. */
  canEditTasks: boolean;
  memberCount: number;
  /** Up to PROJECT_LIMITS.memberPreview members, owners first. */
  members: ProjectMember[];
  taskCounts: TaskCounts;
  taskTotal: number;
  /** Share of tasks that are DONE, 0–100. */
  progress: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  /** Every member, owners first. */
  members: ProjectMember[];
  labels: string[];
}

export interface TaskSummary {
  id: string;
  projectId: string;
  number: number;
  /** Display key, e.g. VEL-12. */
  key: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  labels: string[];
  /** YYYY-MM-DD */
  dueDate: string | null;
  assignee: UserRef | null;
  reporter: UserRef;
  commentCount: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDetail extends TaskSummary {
  description: string | null;
  project: ProjectRef;
  canEdit: boolean;
}

export interface MyTask extends TaskSummary {
  project: ProjectRef;
}

export interface BoardColumn {
  status: TaskStatus;
  tasks: TaskSummary[];
}

export interface ProjectBoard {
  projectId: string;
  columns: BoardColumn[];
  /** True when filters were applied (column totals are then partial). */
  filtered: boolean;
}

export interface TaskComment {
  id: string;
  taskId: string;
  body: string;
  author: UserRef;
  canEdit: boolean;
  canDelete: boolean;
  edited: boolean;
  createdAt: string;
  updatedAt: string;
}

// ─── Request payloads ────────────────────────────────────────────────────────

export interface ProjectMemberInput {
  userId: string;
  role: ProjectRole;
}

export interface CreateProjectRequest {
  name: string;
  key: string;
  description?: string;
  color: AccentColor;
  members?: ProjectMemberInput[];
}

export interface UpdateProjectRequest {
  name?: string;
  description?: string;
  color?: AccentColor;
  status?: ProjectStatus;
}

export interface ReplaceMembersRequest {
  members: ProjectMemberInput[];
}

export interface CreateTaskRequest {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigneeId?: string | null;
  dueDate?: string | null;
  labels?: string[];
}

export type UpdateTaskRequest = Partial<CreateTaskRequest>;

/** Drop a task into `status`, between `afterId` (the task above) and `beforeId` (the task below). */
export interface MoveTaskRequest {
  status: TaskStatus;
  beforeId?: string;
  afterId?: string;
}

// ─── Zod schemas (forms) ─────────────────────────────────────────────────────

const projectName = z
  .string()
  .trim()
  .min(PROJECT_LIMITS.nameMin, `Name must be at least ${PROJECT_LIMITS.nameMin} characters`)
  .max(PROJECT_LIMITS.nameMax, `Name must be at most ${PROJECT_LIMITS.nameMax} characters`);

const projectDescription = z
  .string()
  .trim()
  .max(PROJECT_LIMITS.descriptionMax, `Description must be at most ${PROJECT_LIMITS.descriptionMax} characters`);

export const projectKeyField = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(PROJECT_KEY_REGEX, `Use ${PROJECT_LIMITS.keyMin}–${PROJECT_LIMITS.keyMax} letters (A–Z)`));

export const projectMemberSchema = z.object({
  userId: z.uuid('Invalid person'),
  role: z.enum(PROJECT_ROLES),
});

export const projectMembersSchema = z
  .array(projectMemberSchema)
  .max(PROJECT_LIMITS.membersMax, `A project can have at most ${PROJECT_LIMITS.membersMax} members`)
  .refine((list) => new Set(list.map((m) => m.userId)).size === list.length, 'Each person can only be added once');

export const projectCreateSchema = z.object({
  name: projectName,
  key: projectKeyField,
  description: projectDescription,
  color: z.enum(ACCENT_COLORS),
  members: projectMembersSchema,
});
export type ProjectCreateInput = z.input<typeof projectCreateSchema>;
export type ProjectCreateValues = z.output<typeof projectCreateSchema>;

export const projectUpdateSchema = z.object({
  name: projectName,
  description: projectDescription,
  color: z.enum(ACCENT_COLORS),
});
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;

/** Member list replacement: at least one owner must remain. */
export const projectMembersReplaceSchema = z.object({
  members: projectMembersSchema.refine((list) => list.some((m) => m.role === 'OWNER'), 'At least one owner must remain'),
});
export type ProjectMembersReplaceInput = z.infer<typeof projectMembersReplaceSchema>;

export const taskLabelField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(PROJECT_LIMITS.labelMax, `Labels must be at most ${PROJECT_LIMITS.labelMax} characters`)
  .regex(TAG_REGEX, 'Labels can contain letters, numbers, spaces, - and _');

export const taskFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Title is required')
    .max(PROJECT_LIMITS.taskTitleMax, `Title must be at most ${PROJECT_LIMITS.taskTitleMax} characters`),
  description: z
    .string()
    .trim()
    .max(PROJECT_LIMITS.taskDescriptionMax, `Description must be at most ${PROJECT_LIMITS.taskDescriptionMax} characters`),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  assigneeId: z.union([z.literal(''), z.uuid('Invalid selection')]),
  dueDate: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')]),
  labels: z
    .array(taskLabelField)
    .max(PROJECT_LIMITS.labelsMax, `Use at most ${PROJECT_LIMITS.labelsMax} labels`)
    .refine((l) => new Set(l).size === l.length, 'Labels must be unique'),
});
export type TaskFormInput = z.input<typeof taskFormSchema>;
export type TaskFormValues = z.output<typeof taskFormSchema>;

export const taskQuickAddSchema = taskFormSchema.pick({ title: true });

export const taskCommentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write a comment first')
    .max(PROJECT_LIMITS.commentMax, `Comments must be at most ${PROJECT_LIMITS.commentMax} characters`),
});
export type TaskCommentInput = z.infer<typeof taskCommentSchema>;

