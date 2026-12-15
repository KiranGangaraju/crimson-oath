import { Injectable } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  NOTIFICATION_TYPES,
  PROJECT_LIMITS,
  PROJECT_ROLE_LABELS,
  type AccentColor,
  type FieldError,
  type ProjectDetail,
  type ProjectRole,
  type ProjectStatus,
  type ProjectSummary,
  type TaskCounts,
} from '@vellum/shared';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import { can, type AuthUser, type RequestContext } from '../common/auth-user';
import { paginated, skipTake, type Paginated } from '../common/utils/pagination';
import { blankToNull } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { NotificationCenterService } from '../notification-center/notification-center.service';
import { toUserRef, userRefSelect } from '../users/user.mapper';
import type { CreateProjectDto, ProjectMemberDto, ProjectQueryDto, ReplaceMembersDto, UpdateProjectDto } from './dto/projects.dto';
import { addedMembers, canEditTasksIn, resolveProjectAccess, type ProjectAccess } from './project-access';
import { emptyCounts, memberInclude, progressOf, sortMembers, toMember } from './project.mapper';

const summaryInclude = {
  owner: { select: userRefSelect },
  members: { include: memberInclude, orderBy: [{ role: 'asc' }, { createdAt: 'asc' }], take: PROJECT_LIMITS.memberPreview },
  _count: { select: { members: true } },
} satisfies Prisma.ProjectInclude;

const detailInclude = {
  owner: { select: userRefSelect },
  members: { include: memberInclude, orderBy: [{ role: 'asc' }, { createdAt: 'asc' }] },
  _count: { select: { members: true } },
} satisfies Prisma.ProjectInclude;

type SummaryRecord = Prisma.ProjectGetPayload<{ include: typeof summaryInclude }>;

const SORT: Record<ProjectQueryDto['sortBy'], (o: Prisma.SortOrder) => Prisma.ProjectOrderByWithRelationInput> = {
  name: (o) => ({ name: o }),
  updatedAt: (o) => ({ updatedAt: o }),
  createdAt: (o) => ({ createdAt: o }),
};

/** A project the caller can read, with what they may do in it. */
export interface ResolvedProject {
  project: { id: string; key: string; name: string; color: string; status: ProjectStatus; ownerId: string };
  access: ProjectAccess;
}

export const projectLink = (projectId: string, taskId?: string) => (taskId ? `/projects/${projectId}?task=${taskId}` : `/projects/${projectId}`);

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogsService,
    private readonly notifications: NotificationCenterService,
  ) {}

  /** Row-level rule shared by every read path: members see their projects, managers see all. */
  accessibleWhere(user: AuthUser): Prisma.ProjectWhereInput {
    return can(user, 'projects.manage') ? {} : { members: { some: { userId: user.id } } };
  }

  /** Loads a project and the caller's access. Non-members get 404 so that ids are not confirmed to exist. */
  async resolve(user: AuthUser, projectId: string): Promise<ResolvedProject> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, key: true, name: true, color: true, status: true, ownerId: true, members: { where: { userId: user.id }, select: { role: true } } },
    });
    const access = resolveProjectAccess(project?.members[0]?.role ?? null, can(user, 'projects.manage'));
    if (!project || !access.canRead) throw AppException.notFound('Project');
    return {
      project: { id: project.id, key: project.key, name: project.name, color: project.color, status: project.status, ownerId: project.ownerId },
      access,
    };
  }

  async list(user: AuthUser, query: ProjectQueryDto): Promise<Paginated<ProjectSummary>> {
    const and: Prisma.ProjectWhereInput[] = [this.accessibleWhere(user)];
    if (query.scope === 'mine') and.push({ members: { some: { userId: user.id } } });
    if (query.status) and.push({ status: query.status });
    if (query.search) {
      and.push({
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { key: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
        ],
      });
    }
    const where: Prisma.ProjectWhereInput = { AND: and };
    const [total, rows] = await Promise.all([
      this.prisma.project.count({ where }),
      this.prisma.project.findMany({
        where,
        include: summaryInclude,
        orderBy: [SORT[query.sortBy](query.sortOrder), { id: 'asc' }],
        ...skipTake(query.page, query.pageSize),
      }),
    ]);
    const ids = rows.map((r) => r.id);
    const [counts, roles] = await Promise.all([this.taskCounts(ids), this.rolesOf(user.id, ids)]);
    return paginated(
      rows.map((row) => this.toSummary(row, counts.get(row.id) ?? emptyCounts(), roles.get(row.id) ?? null, user)),
      total,
      query.page,
      query.pageSize,
    );
  }

  async get(user: AuthUser, id: string): Promise<ProjectDetail> {
    await this.resolve(user, id);
    return this.loadDetail(user, id);
  }

  async create(user: AuthUser, dto: CreateProjectDto, ctx: RequestContext): Promise<ProjectDetail> {
    const members = this.validateMemberList(dto.members ?? [], { requireOwner: false }).filter((m) => m.userId !== user.id);
    await this.assertActiveUsers(members.map((m) => m.userId));
    await this.assertKeyAvailable(dto.key);

    let projectId: string;
    try {
      const project = await this.prisma.project.create({
        data: {
          key: dto.key,
          name: dto.name,
          description: blankToNull(dto.description),
          color: dto.color,
          ownerId: user.id,
          members: { create: [{ userId: user.id, role: 'OWNER' }, ...members.map((m) => ({ userId: m.userId, role: m.role }))] },
        },
        select: { id: true },
      });
      projectId = project.id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw this.keyClash();
      throw error;
    }

    await this.activity.record({
      action: ACTIVITY_ACTIONS.PROJECT_CREATED,
      actorId: user.id,
      entityType: 'project',
      entityId: projectId,
      entityLabel: dto.name,
      metadata: { key: dto.key, members: members.length + 1 },
      ipAddress: ctx.ipAddress,
    });
    await this.notifyAdded(user, { id: projectId, name: dto.name }, members);
    return this.loadDetail(user, projectId);
  }

  async update(user: AuthUser, id: string, dto: UpdateProjectDto, ctx: RequestContext): Promise<ProjectDetail> {
    const { project } = await this.resolveManageable(user, id);
    const statusChanged = dto.status !== undefined && dto.status !== project.status;
    const fieldsChanged = dto.name !== undefined || dto.description !== undefined || dto.color !== undefined;

    const updated = await this.prisma.project.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description === undefined ? undefined : blankToNull(dto.description),
        color: dto.color,
        status: dto.status,
      },
      select: { name: true, status: true },
    });

    if (fieldsChanged) {
      const changed = (['name', 'description', 'color'] as const).filter((k) => dto[k] !== undefined).join(',');
      await this.activity.record({ action: ACTIVITY_ACTIONS.PROJECT_UPDATED, actorId: user.id, entityType: 'project', entityId: id, entityLabel: updated.name, metadata: { changed }, ipAddress: ctx.ipAddress });
    }
    if (statusChanged) {
      await this.activity.record({ action: ACTIVITY_ACTIONS.PROJECT_ARCHIVED, actorId: user.id, entityType: 'project', entityId: id, entityLabel: updated.name, metadata: { archived: updated.status === 'ARCHIVED' }, ipAddress: ctx.ipAddress });
    }
    return this.loadDetail(user, id);
  }

  async remove(user: AuthUser, id: string, ctx: RequestContext): Promise<void> {
    const { project } = await this.resolveManageable(user, id, 'Only a project owner can delete this project');
    await this.prisma.project.delete({ where: { id } });
    await this.activity.record({ action: ACTIVITY_ACTIONS.PROJECT_DELETED, actorId: user.id, entityType: 'project', entityId: id, entityLabel: project.name, metadata: { key: project.key }, ipAddress: ctx.ipAddress });
  }

  async replaceMembers(user: AuthUser, id: string, dto: ReplaceMembersDto, ctx: RequestContext): Promise<ProjectDetail> {
    const { project } = await this.resolveManageable(user, id, 'Only a project owner can change members');
    const next = this.validateMemberList(dto.members, { requireOwner: true });
    const current = await this.prisma.projectMember.findMany({ where: { projectId: id }, select: { userId: true, role: true } });
    const currentIds = current.map((m) => m.userId);
    const nextIds = next.map((m) => m.userId);
    const added = addedMembers(currentIds, nextIds);
    const removed = currentIds.filter((uid) => !nextIds.includes(uid));
    const roleChanges = next.filter((m) => current.some((c) => c.userId === m.userId && c.role !== m.role));
    await this.assertActiveUsers(added);

    await this.prisma.$transaction(async (tx) => {
      if (removed.length) {
        await tx.projectMember.deleteMany({ where: { projectId: id, userId: { in: removed } } });
        // People who leave a project stop owning its work.
        await tx.task.updateMany({ where: { projectId: id, assigneeId: { in: removed } }, data: { assigneeId: null } });
      }
      for (const m of roleChanges) {
        await tx.projectMember.update({ where: { projectId_userId: { projectId: id, userId: m.userId } }, data: { role: m.role } });
      }
      if (added.length) {
        await tx.projectMember.createMany({ data: next.filter((m) => added.includes(m.userId)).map((m) => ({ projectId: id, userId: m.userId, role: m.role })) });
      }
      await tx.project.update({ where: { id }, data: { updatedAt: new Date() } });
    });

    await this.activity.record({
      action: ACTIVITY_ACTIONS.PROJECT_MEMBERS_CHANGED,
      actorId: user.id,
      entityType: 'project',
      entityId: id,
      entityLabel: project.name,
      metadata: { added: added.length, removed: removed.length, roleChanges: roleChanges.length, members: next.length },
      ipAddress: ctx.ipAddress,
    });
    await this.notifyAdded(user, project, next.filter((m) => added.includes(m.userId)));
    return this.loadDetail(user, id);
  }

  /** Distinct labels used across a project's tasks, for filter and autocomplete. */
  async labels(projectId: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ label: string }[]>`
      SELECT DISTINCT unnest(labels) AS label FROM tasks WHERE project_id = ${projectId}::uuid ORDER BY 1 LIMIT 200`;
    return rows.map((r) => r.label);
  }

  private async resolveManageable(user: AuthUser, id: string, message = 'Only a project owner can change this project'): Promise<ResolvedProject> {
    const resolved = await this.resolve(user, id);
    if (!resolved.access.canManage) throw AppException.forbidden(message);
    return resolved;
  }

  /** Detail without an access check (callers have already authorised, or have just changed membership). */
  private async loadDetail(user: AuthUser, id: string): Promise<ProjectDetail> {
    const row = await this.prisma.project.findUnique({ where: { id }, include: detailInclude });
    if (!row) throw AppException.notFound('Project');
    const [counts, labels] = await Promise.all([this.taskCounts([id]), this.labels(id)]);
    const myRole = row.members.find((m) => m.userId === user.id)?.role ?? null;
    const summary = this.toSummary(row, counts.get(id) ?? emptyCounts(), myRole, user);
    return { ...summary, members: sortMembers(row.members).map(toMember), labels };
  }

  private async taskCounts(projectIds: string[]): Promise<Map<string, TaskCounts>> {
    const result = new Map<string, TaskCounts>();
    if (projectIds.length === 0) return result;
    const grouped = await this.prisma.task.groupBy({
      by: ['projectId', 'status'],
      where: { projectId: { in: projectIds } },
      _count: { _all: true },
    });
    for (const g of grouped) {
      const counts = result.get(g.projectId) ?? emptyCounts();
      counts[g.status] = g._count._all;
      result.set(g.projectId, counts);
    }
    return result;
  }

  private async rolesOf(userId: string, projectIds: string[]): Promise<Map<string, ProjectRole>> {
    if (projectIds.length === 0) return new Map();
    const rows = await this.prisma.projectMember.findMany({ where: { userId, projectId: { in: projectIds } }, select: { projectId: true, role: true } });
    return new Map(rows.map((r) => [r.projectId, r.role]));
  }

  private toSummary(row: SummaryRecord, counts: TaskCounts, myRole: ProjectRole | null, user: AuthUser): ProjectSummary {
    const access = resolveProjectAccess(myRole, can(user, 'projects.manage'));
    const { total, progress } = progressOf(counts);
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      color: row.color as AccentColor,
      description: row.description,
      status: row.status,
      owner: toUserRef(row.owner),
      myRole,
      canManage: access.canManage,
      canEditTasks: canEditTasksIn(access, row.status),
      memberCount: row._count.members,
      members: sortMembers(row.members).slice(0, PROJECT_LIMITS.memberPreview).map(toMember),
      taskCounts: counts,
      taskTotal: total,
      progress,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private validateMemberList(members: ProjectMemberDto[], options: { requireOwner: boolean }): ProjectMemberDto[] {
    const errors: FieldError[] = [];
    const ids = members.map((m) => m.userId.toLowerCase());
    if (new Set(ids).size !== ids.length) errors.push({ field: 'members', message: 'Each person can only be added once' });
    if (errors.length) throw AppException.validation(errors);
    if (options.requireOwner && !members.some((m) => m.role === 'OWNER')) {
      throw AppException.businessRule('At least one owner must remain', 'members');
    }
    return members.map((m) => ({ userId: m.userId.toLowerCase(), role: m.role }));
  }

  private async assertActiveUsers(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const found = await this.prisma.user.count({ where: { id: { in: ids }, status: 'ACTIVE' } });
    if (found !== ids.length) throw AppException.validation([{ field: 'members', message: 'Some people are not active members of the workspace' }]);
  }

  private async assertKeyAvailable(key: string): Promise<void> {
    const clash = await this.prisma.project.findUnique({ where: { key }, select: { id: true } });
    if (clash) throw this.keyClash();
  }

  private keyClash(): AppException {
    return AppException.conflict('Another project already uses this key', 'key');
  }

  private async notifyAdded(actor: AuthUser, project: { id: string; name: string }, members: { userId: string; role: ProjectRole }[]): Promise<void> {
    await this.notifications.notify(
      members.map((m) => ({
        userId: m.userId,
        type: NOTIFICATION_TYPES.PROJECT_ADDED,
        title: `You were added to ${project.name}`,
        body: `Your role: ${PROJECT_ROLE_LABELS[m.role]}`,
        link: projectLink(project.id),
        actorId: actor.id,
      })),
    );
  }
}
