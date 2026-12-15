import { Injectable } from '@nestjs/common';
import { API_LOG_LIMITS } from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import type { ActivityQueryDto } from '../activity-logs/dto/activity-query.dto';
import { toCsv } from './api-logs.utils';

export const AUDIT_CSV_HEADERS = ['Time (UTC)', 'Action', 'Actor', 'Actor email', 'Entity type', 'Entity', 'Entity ID', 'IP address', 'Details'];

/** CSV export of the workspace activity trail, using the same filters as GET /activity. */
@Injectable()
export class AuditExportService {
  constructor(private readonly prisma: PrismaService) {}

  async exportCsv(query: ActivityQueryDto): Promise<{ csv: string; rows: number; truncated: boolean }> {
    const where = buildActivityWhere(query);
    const rows = await this.prisma.activityLog.findMany({
      where,
      orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
      take: API_LOG_LIMITS.exportMaxRows + 1,
      include: { actor: { select: { firstName: true, lastName: true, email: true } } },
    });
    const truncated = rows.length > API_LOG_LIMITS.exportMaxRows;
    const kept = truncated ? rows.slice(0, API_LOG_LIMITS.exportMaxRows) : rows;
    const csv = toCsv(
      AUDIT_CSV_HEADERS,
      kept.map((row) => {
        const metadata = row.metadata as Record<string, unknown> | null;
        return [
          row.createdAt.toISOString(),
          row.action,
          row.actor ? `${row.actor.firstName} ${row.actor.lastName}` : '',
          row.actor?.email ?? '',
          row.entityType,
          row.entityLabel,
          row.entityId,
          row.ipAddress,
          metadata && Object.keys(metadata).length ? JSON.stringify(metadata) : '',
        ];
      }),
    );
    return { csv, rows: kept.length, truncated };
  }
}

/** Mirrors ActivityLogsService's filters (from/to are whole UTC days). */
export function buildActivityWhere(query: ActivityQueryDto): Prisma.ActivityLogWhereInput {
  const and: Prisma.ActivityLogWhereInput[] = [];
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
