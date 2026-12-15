import { Injectable, Logger } from '@nestjs/common';
import type { ActivityAction, ActivityEntry } from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { paginated, skipTake, type Paginated } from '../common/utils/pagination';
import { toUserRef, userRefSelect } from '../users/user.mapper';
import type { ActivityQueryDto } from './dto/activity-query.dto';

export interface ActivityRecord {
  action: ActivityAction;
  actorId?: string | null;
  entityType?: 'user' | 'document' | 'role' | 'category' | 'session' | 'project' | 'task' | 'event' | 'log' | 'notification' | null;
  entityId?: string | null;
  entityLabel?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
  ipAddress?: string | null;
}

type Db = Pick<PrismaService, 'activityLog'> | Prisma.TransactionClient;

@Injectable()
export class ActivityLogsService {
  private readonly logger = new Logger(ActivityLogsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Audit writes never fail the business operation that triggered them. */
  async record(entry: ActivityRecord, db: Db = this.prisma): Promise<void> {
    try {
      await db.activityLog.create({
        data: {
          action: entry.action,
          actorId: entry.actorId ?? null,
          entityType: entry.entityType ?? null,
          entityId: entry.entityId ?? null,
          entityLabel: entry.entityLabel?.slice(0, 200) ?? null,
          metadata: entry.metadata ?? {},
          ipAddress: entry.ipAddress ?? null,
        },
      });
    } catch (error) {
      this.logger.error({ message: 'Failed to write activity log', action: entry.action }, (error as Error).stack);
    }
  }

  async list(query: ActivityQueryDto, scope: { actorId?: string }): Promise<Paginated<ActivityEntry>> {
    const where = this.buildWhere(query, scope);
    const [total, rows] = await Promise.all([
      this.prisma.activityLog.count({ where }),
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        ...skipTake(query.page, query.pageSize),
        include: { actor: { select: userRefSelect } },
      }),
    ]);
    return paginated(rows.map((row) => this.toEntry(row)), total, query.page, query.pageSize);
  }

  async recent(limit: number, scope: { actorId?: string }): Promise<ActivityEntry[]> {
    const rows = await this.prisma.activityLog.findMany({
      where: scope.actorId ? { actorId: scope.actorId } : {},
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { actor: { select: userRefSelect } },
    });
    return rows.map((row) => this.toEntry(row));
  }

  private buildWhere(query: ActivityQueryDto, scope: { actorId?: string }): Prisma.ActivityLogWhereInput {
    const and: Prisma.ActivityLogWhereInput[] = [];
    if (scope.actorId) and.push({ actorId: scope.actorId });
    if (query.actorId) and.push({ actorId: query.actorId });
    if (query.action) and.push({ action: query.action });
    if (query.category) and.push({ action: { startsWith: `${query.category}.` } });
    if (query.entityType) and.push({ entityType: query.entityType });
    if (query.entityId) and.push({ entityId: query.entityId });
    if (query.from) and.push({ createdAt: { gte: new Date(`${query.from}T00:00:00.000Z`) } });
    if (query.to) and.push({ createdAt: { lt: new Date(new Date(`${query.to}T00:00:00.000Z`).getTime() + 86_400_000) } });
    if (query.search) and.push({ entityLabel: { contains: query.search, mode: 'insensitive' } });
    return and.length ? { AND: and } : {};
  }

  private toEntry(
    row: Prisma.ActivityLogGetPayload<{ include: { actor: { select: typeof userRefSelect } } }>,
  ): ActivityEntry {
    return {
      id: row.id,
      action: row.action as ActivityAction,
      entityType: row.entityType,
      entityId: row.entityId,
      entityLabel: row.entityLabel,
      metadata: (row.metadata ?? {}) as ActivityEntry['metadata'],
      actor: row.actor ? toUserRef(row.actor) : null,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
