import { Injectable } from '@nestjs/common';
import { DOCUMENT_FILE_TYPES, type CategoryColor, type DashboardSummary } from '@vellum/shared';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { can, type AuthUser } from '../common/auth-user';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { DocumentsService } from '../documents/documents.service';

const DAY_MS = 86_400_000;
const TREND_DAYS = 30;

function utcMidnight(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
    private readonly activity: ActivityLogsService,
  ) {}

  async summary(user: AuthUser): Promise<DashboardSummary> {
    const today = utcMidnight(new Date());
    const since = new Date(today.getTime() - (TREND_DAYS - 1) * DAY_MS);
    const accessible = this.documents.accessibleWhere(user);
    const activityScope = can(user, 'activity.read') ? {} : { actorId: user.id };

    const [accessibleCount, owned, recentUploads, storage, dueForReview, byCategory, byExtension, activityCount, trend, people, recentDocuments, recentActivity] =
      await Promise.all([
        this.prisma.document.count({ where: accessible }),
        this.prisma.document.count({ where: { ownerId: user.id } }),
        this.prisma.document.count({ where: { AND: [accessible, { createdAt: { gte: since } }] } }),
        this.prisma.document.aggregate({ where: accessible, _sum: { size: true } }),
        this.prisma.document.count({
          where: { AND: [accessible, { reviewDate: { gte: today, lt: new Date(today.getTime() + 30 * DAY_MS) } }] },
        }),
        this.prisma.document.groupBy({ by: ['categoryId'], where: accessible, _count: { _all: true } }),
        this.prisma.document.groupBy({ by: ['extension'], where: accessible, _count: { _all: true }, _sum: { size: true } }),
        this.prisma.activityLog.count({ where: { ...activityScope, createdAt: { gte: new Date(Date.now() - 7 * DAY_MS) } } }),
        this.uploadsByDay(user, since),
        can(user, 'users.read') ? this.prisma.user.groupBy({ by: ['status'], _count: { _all: true } }) : Promise.resolve(null),
        this.documents.recent(user, 5),
        this.activity.recent(8, activityScope),
      ]);

    const categoryIds = byCategory.map((c) => c.categoryId).filter((id): id is string => id !== null);
    const categories = categoryIds.length
      ? await this.prisma.category.findMany({ where: { id: { in: categoryIds } }, select: { id: true, name: true, color: true } })
      : [];
    const categoryById = new Map(categories.map((c) => [c.id, c]));

    const kinds = new Map<string, { count: number; bytes: number }>();
    for (const row of byExtension) {
      const kind = DOCUMENT_FILE_TYPES.find((t) => t.extension === row.extension)?.kind ?? 'other';
      const entry = kinds.get(kind) ?? { count: 0, bytes: 0 };
      entry.count += row._count._all;
      entry.bytes += Number(row._sum.size ?? 0n);
      kinds.set(kind, entry);
    }

    const counts = new Map(trend.map((r) => [r.day, r.count]));
    const uploadsByDay = Array.from({ length: TREND_DAYS }, (_, i) => {
      const date = new Date(since.getTime() + i * DAY_MS).toISOString().slice(0, 10);
      return { date, count: counts.get(date) ?? 0 };
    });

    const statusCount = (status: string) => people?.find((p) => p.status === status)?._count._all ?? 0;

    return {
      documents: {
        accessible: accessibleCount,
        owned,
        uploadedLast30Days: recentUploads,
        storageBytes: Number(storage._sum.size ?? 0n),
        dueForReview,
      },
      people: people
        ? {
            total: people.reduce((sum, p) => sum + p._count._all, 0),
            active: statusCount('ACTIVE'),
            pending: statusCount('PENDING'),
            deactivated: statusCount('DEACTIVATED'),
          }
        : null,
      activityLast7Days: activityCount,
      uploadsByDay,
      documentsByCategory: byCategory
        .map((row) => {
          const category = row.categoryId ? categoryById.get(row.categoryId) : undefined;
          return {
            id: category?.id ?? null,
            name: category?.name ?? 'Uncategorised',
            color: (category?.color as CategoryColor | undefined) ?? null,
            count: row._count._all,
          };
        })
        .sort((a, b) => b.count - a.count),
      documentsByType: [...kinds.entries()].map(([kind, v]) => ({ kind, ...v })).sort((a, b) => b.count - a.count),
      recentDocuments,
      recentActivity,
    };
  }

  /** Daily upload counts for the trend chart; parameterised SQL mirroring DocumentsService.accessibleWhere. */
  private uploadsByDay(user: AuthUser, since: Date): Promise<{ day: string; count: number }[]> {
    const access = can(user, 'documents.manage')
      ? Prisma.sql`TRUE`
      : Prisma.sql`(d.owner_id = ${user.id}::uuid
          OR d.visibility = 'WORKSPACE'
          OR (d.visibility = 'SHARED' AND EXISTS (
            SELECT 1 FROM document_shares s WHERE s.document_id = d.id AND s.user_id = ${user.id}::uuid)))`;
    return this.prisma.$queryRaw<{ day: string; count: number }[]>`
      SELECT to_char(date_trunc('day', d.created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, count(*)::int AS count
      FROM documents d
      WHERE d.created_at >= ${since} AND ${access}
      GROUP BY 1
      ORDER BY 1`;
  }
}
