import { Injectable } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  NOTIFICATION_TYPES,
  PROJECT_LIMITS,
  TASK_STATUSES,
  taskKey,
  type MyTask,
  type ProjectBoard,
  type TaskComment,
  type TaskDetail,
  type TaskStatus,
  type TaskSummary,
} from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import { can, type AuthUser, type RequestContext } from '../common/auth-user';
import { paginated, skipTake, type Paginated } from '../common/utils/pagination';
import { blankToNull } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { NotificationCenterService } from '../notification-center/notification-center.service';
import { toUserRef, userRefSelect } from '../users/user.mapper';
import type { BoardQueryDto, CommentDto, CreateTaskDto, MoveTaskDto, TaskFilterDto, TaskQueryDto, UpdateTaskDto } from './dto/projects.dto';
import { canEditTasksIn, commentPermissions, resolveProjectAccess, type ProjectAccess } from './project-access';
import { parseDate, projectRefSelect, taskSummaryInclude, toProjectRef, toTaskSummary } from './project.mapper';
import { positionAtEnd, positionBetween, rebalancedPositions } from './positioning';
import { projectLink, ProjectsService, type ResolvedProject } from './projects.service';

const commentInclude = { author: { select: userRefSelect } } satisfies Prisma.TaskCommentInclude;
type CommentRecord = Prisma.TaskCommentGetPayload<{ include: typeof commentInclude }>;

const TASK_SORT: Record<TaskQueryDto['sortBy'], (o: Prisma.SortOrder) => Prisma.TaskOrderByWithRelationInput> = {
  createdAt: (o) => ({ createdAt: o }),
  updatedAt: (o) => ({ updatedAt: o }),
  dueDate: (o) => ({ dueDate: { sort: o, nulls: 'last' } }),
  priority: (o) => ({ priority: o }),
  number: (o) => ({ number: o }),
  title: (o) => ({ title: o }),
  status: (o) => ({ status: o }),
};

const KEY_SEARCH = /^(?:[a-z]{2,6}-)?(\d{1,9})$/i;

type Tx = Prisma.TransactionClient;

interface LoadedTask {
  task: Prisma.TaskGetPayload<{ include: typeof taskSummaryInclude }> & { description: string | null };
  project: ResolvedProject['project'];
  access: ProjectAccess;
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly activity: ActivityLogsService,
    private readonly notifications: NotificationCenterService,
  ) {}

  // ─── Reads ─────────────────────────────────────────────────────────────────

  async board(user: AuthUser, projectId: string, query: BoardQueryDto): Promise<ProjectBoard> {
    await this.projects.resolve(user, projectId);
    const rows = await this.prisma.task.findMany({
      where: this.filterWhere(projectId, query, user.id),
      include: taskSummaryInclude,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      take: PROJECT_LIMITS.boardMaxTasks,
    });
    const tasks = rows.map(toTaskSummary);
    return {
      projectId,
      columns: TASK_STATUSES.map((status) => ({ status, tasks: tasks.filter((t) => t.status === status) })),
      filtered: Boolean(query.assigneeId || query.priority || query.label || query.search),
    };
  }

  async list(user: AuthUser, projectId: string, query: TaskQueryDto): Promise<Paginated<TaskSummary>> {
    await this.projects.resolve(user, projectId);
    const where: Prisma.TaskWhereInput = { AND: [this.filterWhere(projectId, query, user.id), ...(query.status ? [{ status: query.status }] : [])] };
    const [total, rows] = await Promise.all([
      this.prisma.task.count({ where }),
      this.prisma.task.findMany({
        where,
        include: taskSummaryInclude,
        orderBy: [TASK_SORT[query.sortBy](query.sortOrder), { number: 'asc' }],
        ...skipTake(query.page, query.pageSize),
      }),
    ]);
    return paginated(rows.map(toTaskSummary), total, query.page, query.pageSize);
  }

  /** Open tasks assigned to the caller across their active projects, soonest due first. */
  async mine(user: AuthUser, limit: number): Promise<MyTask[]> {
    const rows = await this.prisma.task.findMany({
      where: {
        assigneeId: user.id,
        status: { not: 'DONE' },
        project: { status: 'ACTIVE', members: { some: { userId: user.id } } },
      },
      include: taskSummaryInclude,
      orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { priority: 'desc' }, { createdAt: 'asc' }],
      take: limit,
    });
    return rows.map((row) => ({ ...toTaskSummary(row), project: toProjectRef(row.project) }));
  }

  async get(user: AuthUser, id: string): Promise<TaskDetail> {
    const loaded = await this.load(user, id);
    return this.toDetail(loaded);
  }

  // ─── Writes ────────────────────────────────────────────────────────────────

  async create(user: AuthUser, projectId: string, dto: CreateTaskDto, ctx: RequestContext): Promise<TaskDetail> {
    const resolved = await this.projects.resolve(user, projectId);
    this.assertCanWrite(resolved.access, resolved.project.status);
    const labels = this.uniqueLabels(dto.labels);
    if (dto.assigneeId) await this.assertMember(projectId, dto.assigneeId);
    const status: TaskStatus = dto.status ?? 'TODO';

    const created = await this.prisma.$transaction(async (tx) => {
      // Incrementing the counter locks the project row, so concurrent creates get distinct numbers.
      const counter = await tx.project.update({ where: { id: projectId }, data: { taskCounter: { increment: 1 } }, select: { taskCounter: true } });
      const last = await tx.task.findFirst({ where: { projectId, status }, orderBy: { position: 'desc' }, select: { position: true } });
      return tx.task.create({
        data: {
          projectId,
          number: counter.taskCounter,
          title: dto.title,
          description: blankToNull(dto.description),
          status,
          priority: dto.priority ?? 'MEDIUM',
          position: positionAtEnd(last?.position ?? null),
          labels: labels ?? [],
          dueDate: dto.dueDate ? parseDate(dto.dueDate) : null,
          assigneeId: dto.assigneeId ?? null,
          reporterId: user.id,
          completedAt: status === 'DONE' ? new Date() : null,
        },
        select: { id: true, number: true },
      });
    });

    const key = taskKey(resolved.project.key, created.number);
    await this.activity.record({
      action: ACTIVITY_ACTIONS.TASK_CREATED,
      actorId: user.id,
      entityType: 'task',
      entityId: created.id,
      entityLabel: `${key} ${dto.title}`,
      metadata: { projectId, status },
      ipAddress: ctx.ipAddress,
    });
    if (dto.assigneeId) await this.notifyAssigned(user, dto.assigneeId, { id: created.id, key, title: dto.title, projectId });
    return this.get(user, created.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateTaskDto, ctx: RequestContext): Promise<TaskDetail> {
    const { task, project, access } = await this.load(user, id);
    this.assertCanWrite(access, project.status);
    const labels = this.uniqueLabels(dto.labels);
    const assigneeChanged = dto.assigneeId !== undefined && dto.assigneeId !== task.assigneeId;
    if (assigneeChanged && dto.assigneeId) await this.assertMember(project.id, dto.assigneeId);
    const statusChanged = dto.status !== undefined && dto.status !== task.status;

    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.TaskUncheckedUpdateInput = {
        title: dto.title,
        description: dto.description === undefined ? undefined : blankToNull(dto.description),
        priority: dto.priority,
        labels,
        dueDate: dto.dueDate === undefined ? undefined : dto.dueDate === null ? null : parseDate(dto.dueDate),
        assigneeId: dto.assigneeId,
      };
      if (statusChanged && dto.status) {
        const last = await tx.task.findFirst({ where: { projectId: project.id, status: dto.status, id: { not: id } }, orderBy: { position: 'desc' }, select: { position: true } });
        Object.assign(data, { status: dto.status, position: positionAtEnd(last?.position ?? null), completedAt: this.completedAt(task, dto.status) });
      }
      await tx.task.update({ where: { id }, data });
    });

    const changed = (Object.keys(dto) as (keyof UpdateTaskDto)[]).filter((k) => dto[k] !== undefined).join(',');
    const key = taskKey(project.key, task.number);
    await this.activity.record({
      action: ACTIVITY_ACTIONS.TASK_UPDATED,
      actorId: user.id,
      entityType: 'task',
      entityId: id,
      entityLabel: `${key} ${dto.title ?? task.title}`,
      metadata: { projectId: project.id, changed, ...(statusChanged ? { from: task.status, to: dto.status ?? null } : {}) },
      ipAddress: ctx.ipAddress,
    });
    if (assigneeChanged && dto.assigneeId) {
      await this.notifyAssigned(user, dto.assigneeId, { id, key, title: dto.title ?? task.title, projectId: project.id });
    }
    return this.get(user, id);
  }

  async remove(user: AuthUser, id: string, ctx: RequestContext): Promise<void> {
    const { task, project, access } = await this.load(user, id);
    this.assertCanWrite(access, project.status);
    await this.prisma.task.delete({ where: { id } });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.TASK_DELETED,
      actorId: user.id,
      entityType: 'task',
      entityId: id,
      entityLabel: `${taskKey(project.key, task.number)} ${task.title}`,
      metadata: { projectId: project.id },
      ipAddress: ctx.ipAddress,
    });
  }

  /** Drag and drop: moves a task into a column between two neighbours using fractional positions. */
  async move(user: AuthUser, id: string, dto: MoveTaskDto, ctx: RequestContext): Promise<TaskSummary> {
    const { task, project, access } = await this.load(user, id);
    this.assertCanWrite(access, project.status);
    if (dto.beforeId === id || dto.afterId === id) throw AppException.validation([{ field: dto.beforeId === id ? 'beforeId' : 'afterId', message: 'A task cannot be placed next to itself' }]);

    await this.prisma.$transaction(async (tx) => {
      let position = positionBetween(...(await this.neighbours(tx, project.id, id, dto)));
      if (position === null) {
        await this.rebalance(tx, project.id, dto.status, id);
        position = positionBetween(...(await this.neighbours(tx, project.id, id, dto)));
      }
      if (position === null) throw AppException.businessRule('Could not place the task there; refresh the board and try again');
      await tx.task.update({
        where: { id },
        data: { status: dto.status, position, completedAt: this.completedAt(task, dto.status) },
      });
    });

    await this.activity.record({
      action: ACTIVITY_ACTIONS.TASK_MOVED,
      actorId: user.id,
      entityType: 'task',
      entityId: id,
      entityLabel: `${taskKey(project.key, task.number)} ${task.title}`,
      metadata: { projectId: project.id, from: task.status, to: dto.status },
      ipAddress: ctx.ipAddress,
    });
    const row = await this.prisma.task.findUniqueOrThrow({ where: { id }, include: taskSummaryInclude });
    return toTaskSummary(row);
  }

  // ─── Comments ──────────────────────────────────────────────────────────────

  async comments(user: AuthUser, taskId: string): Promise<TaskComment[]> {
    const { access } = await this.load(user, taskId);
    const rows = await this.prisma.taskComment.findMany({ where: { taskId }, include: commentInclude, orderBy: { createdAt: 'asc' }, take: 500 });
    return rows.map((row) => this.toComment(row, access, user));
  }

  async addComment(user: AuthUser, taskId: string, dto: CommentDto, ctx: RequestContext): Promise<TaskComment> {
    const { task, project, access } = await this.load(user, taskId);
    this.assertCanWrite(access, project.status);
    const row = await this.prisma.taskComment.create({ data: { taskId, authorId: user.id, body: dto.body }, include: commentInclude });
    const key = taskKey(project.key, task.number);
    await this.activity.record({
      action: ACTIVITY_ACTIONS.TASK_COMMENTED,
      actorId: user.id,
      entityType: 'task',
      entityId: taskId,
      entityLabel: `${key} ${task.title}`,
      metadata: { projectId: project.id, commentId: row.id },
      ipAddress: ctx.ipAddress,
    });
    const recipients = [...new Set([task.assigneeId, task.reporterId].filter((v): v is string => Boolean(v)))];
    await this.notifications.notify(
      recipients.map((userId) => ({
        userId,
        type: NOTIFICATION_TYPES.TASK_COMMENTED,
        title: `New comment on ${key}`,
        body: `${task.title}: ${dto.body.slice(0, 200)}`,
        link: projectLink(project.id, taskId),
        actorId: user.id,
      })),
    );
    return this.toComment(row, access, user);
  }

  async editComment(user: AuthUser, taskId: string, commentId: string, dto: CommentDto, ctx: RequestContext): Promise<TaskComment> {
    const { task, project, access } = await this.load(user, taskId);
    const comment = await this.findComment(taskId, commentId);
    if (!commentPermissions(access, comment.authorId, user.id).canEdit) throw AppException.forbidden('Only the author can edit this comment');
    const row = await this.prisma.taskComment.update({ where: { id: commentId }, data: { body: dto.body }, include: commentInclude });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.TASK_UPDATED,
      actorId: user.id,
      entityType: 'task',
      entityId: taskId,
      entityLabel: `${taskKey(project.key, task.number)} ${task.title}`,
      metadata: { projectId: project.id, commentId, comment: 'edited' },
      ipAddress: ctx.ipAddress,
    });
    return this.toComment(row, access, user);
  }

  async deleteComment(user: AuthUser, taskId: string, commentId: string, ctx: RequestContext): Promise<void> {
    const { task, project, access } = await this.load(user, taskId);
    const comment = await this.findComment(taskId, commentId);
    if (!commentPermissions(access, comment.authorId, user.id).canDelete) throw AppException.forbidden('Only the author or a project owner can delete this comment');
    await this.prisma.taskComment.delete({ where: { id: commentId } });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.TASK_UPDATED,
      actorId: user.id,
      entityType: 'task',
      entityId: taskId,
      entityLabel: `${taskKey(project.key, task.number)} ${task.title}`,
      metadata: { projectId: project.id, commentId, comment: 'deleted' },
      ipAddress: ctx.ipAddress,
    });
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  /** Loads a task with the caller's access to its project; tasks in projects they cannot read are 404. */
  private async load(user: AuthUser, id: string): Promise<LoadedTask> {
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: {
        ...taskSummaryInclude,
        project: { select: { ...projectRefSelect, status: true, ownerId: true, members: { where: { userId: user.id }, select: { role: true } } } },
      },
    });
    const access = resolveProjectAccess(task?.project.members[0]?.role ?? null, can(user, 'projects.manage'));
    if (!task || !access.canRead) throw AppException.notFound('Task');
    const { project } = task;
    return {
      task,
      project: { id: project.id, key: project.key, name: project.name, color: project.color, status: project.status, ownerId: project.ownerId },
      access,
    };
  }

  private assertCanWrite(access: ProjectAccess, status: ResolvedProject['project']['status']): void {
    if (!access.canWriteTasks) throw AppException.forbidden('Viewers cannot change tasks in this project');
    if (!canEditTasksIn(access, status)) throw AppException.businessRule('This project is archived. Unarchive it to make changes.');
  }

  private async assertMember(projectId: string, userId: string): Promise<void> {
    const member = await this.prisma.projectMember.findUnique({ where: { projectId_userId: { projectId, userId } }, select: { userId: true } });
    if (!member) throw AppException.validation([{ field: 'assigneeId', message: 'The assignee must be a member of this project' }]);
  }

  private uniqueLabels(labels: string[] | undefined): string[] | undefined {
    if (labels === undefined) return undefined;
    if (new Set(labels).size !== labels.length) throw AppException.validation([{ field: 'labels', message: 'Labels must be unique' }]);
    return labels;
  }

  /** completedAt is stamped when a task enters DONE and cleared when it leaves. */
  private completedAt(task: { status: TaskStatus; completedAt: Date | null }, next: TaskStatus): Date | null {
    if (next !== 'DONE') return null;
    return task.status === 'DONE' ? task.completedAt : new Date();
  }

  private filterWhere(projectId: string, query: TaskFilterDto, userId: string): Prisma.TaskWhereInput {
    const and: Prisma.TaskWhereInput[] = [{ projectId }];
    if (query.assigneeId) and.push({ assigneeId: query.assigneeId === 'none' ? null : query.assigneeId === 'me' ? userId : query.assigneeId });
    if (query.priority) and.push({ priority: query.priority });
    if (query.label) and.push({ labels: { has: query.label } });
    if (query.search) {
      const number = KEY_SEARCH.exec(query.search)?.[1];
      and.push({
        OR: [
          { title: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          ...(number ? [{ number: Number(number) }] : []),
        ],
      });
    }
    return { AND: and };
  }

  /** Resolves the positions directly above and below the drop point, from whichever anchors the client sent. */
  private async neighbours(tx: Tx, projectId: string, taskId: string, dto: MoveTaskDto): Promise<[number | null, number | null]> {
    const column = { projectId, status: dto.status, id: { not: taskId } } satisfies Prisma.TaskWhereInput;
    const anchor = async (id: string, field: 'beforeId' | 'afterId') => {
      const row = await tx.task.findFirst({ where: { ...column, id }, select: { position: true } });
      if (!row) throw AppException.validation([{ field, message: 'The neighbouring task must be in the target column' }]);
      return row.position;
    };
    if (dto.afterId && dto.beforeId) {
      const prev = await anchor(dto.afterId, 'afterId');
      const next = await anchor(dto.beforeId, 'beforeId');
      if (prev > next) throw AppException.validation([{ field: 'beforeId', message: 'The neighbouring tasks are out of order' }]);
      return [prev, next];
    }
    if (dto.beforeId) {
      const next = await anchor(dto.beforeId, 'beforeId');
      const above = await tx.task.findFirst({ where: { ...column, position: { lt: next } }, orderBy: { position: 'desc' }, select: { position: true } });
      return [above?.position ?? null, next];
    }
    if (dto.afterId) {
      const prev = await anchor(dto.afterId, 'afterId');
      const below = await tx.task.findFirst({ where: { ...column, position: { gt: prev } }, orderBy: { position: 'asc' }, select: { position: true } });
      return [prev, below?.position ?? null];
    }
    const last = await tx.task.findFirst({ where: column, orderBy: { position: 'desc' }, select: { position: true } });
    return [last?.position ?? null, null];
  }

  /** Re-spaces a column evenly, keeping its order, when fractional positions run out of precision. */
  private async rebalance(tx: Tx, projectId: string, status: TaskStatus, excludeId: string): Promise<void> {
    const rows = await tx.task.findMany({
      where: { projectId, status, id: { not: excludeId } },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, updatedAt: true },
    });
    const positions = rebalancedPositions(rows.length);
    for (const [i, row] of rows.entries()) {
      await tx.task.update({ where: { id: row.id }, data: { position: positions[i], updatedAt: row.updatedAt } });
    }
  }

  private async findComment(taskId: string, commentId: string) {
    const comment = await this.prisma.taskComment.findFirst({ where: { id: commentId, taskId }, select: { id: true, authorId: true } });
    if (!comment) throw AppException.notFound('Comment');
    return comment;
  }

  private async notifyAssigned(actor: AuthUser, assigneeId: string, task: { id: string; key: string; title: string; projectId: string }): Promise<void> {
    await this.notifications.notify({
      userId: assigneeId,
      type: NOTIFICATION_TYPES.TASK_ASSIGNED,
      title: `You were assigned ${task.key}`,
      body: task.title,
      link: projectLink(task.projectId, task.id),
      actorId: actor.id,
    });
  }

  private toDetail({ task, project, access }: LoadedTask): TaskDetail {
    return {
      ...toTaskSummary({ ...task, project }),
      description: task.description,
      project: toProjectRef(project),
      canEdit: canEditTasksIn(access, project.status),
    };
  }

  private toComment(row: CommentRecord, access: ProjectAccess, user: AuthUser): TaskComment {
    const perms = commentPermissions(access, row.authorId, user.id);
    return {
      id: row.id,
      taskId: row.taskId,
      body: row.body,
      author: toUserRef(row.author),
      canEdit: perms.canEdit,
      canDelete: perms.canDelete,
      edited: row.updatedAt.getTime() - row.createdAt.getTime() > 1000,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

