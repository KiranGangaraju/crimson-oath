import { Injectable } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  STATUS_CLASSES,
  statusClassRange,
  type ApiLogPurgeResult,
  type ApiLogRange,
  type ApiLogSettings,
  type ApiLogStats,
  type ApiRequestLogEntry,
  type StatusClass,
} from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { paginated, skipTake, type Paginated } from '../common/utils/pagination';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { toUserRef, userRefSelect } from '../users/user.mapper';
import type { ApiLogQueryDto } from './dto/api-logs.dto';
import { parseRetentionDays, ratio, RETENTION_SETTING_KEY, roundMs, statsWindow, zeroFill } from './api-logs.utils';

const withUser = { user: { select: userRefSelect } } satisfies Prisma.ApiRequestLogInclude;
type LogRow = Prisma.ApiRequestLogGetPayload<{ include: typeof withUser }>;

interface SummaryRow {
  total: number;
  s2xx: number;
  s3xx: number;
  s4xx: number;
  s5xx: number;
  encrypted: number;
  p50: number | null;
  p95: number | null;
  p99: number | null;
}

@Injectable()
export class ApiLogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogsService,
  ) {}

  async list(query: ApiLogQueryDto): Promise<Paginated<ApiRequestLogEntry>> {
    const where = this.buildWhere(query);
    const [total, rows] = await Promise.all([
      this.prisma.apiRequestLog.count({ where }),
      this.prisma.apiRequestLog.findMany({
        where,
        orderBy: this.orderBy(query),
        ...skipTake(query.page, query.pageSize),
        include: withUser,
      }),
    ]);
    return paginated(rows.map(toEntry), total, query.page, query.pageSize);
  }

  async get(id: string): Promise<ApiRequestLogEntry> {
    const row = await this.prisma.apiRequestLog.findUnique({ where: { id }, include: withUser });
    if (!row) throw AppException.notFound('Log entry');
    return toEntry(row);
  }

  async remove(id: string): Promise<void> {
    const { count } = await this.prisma.apiRequestLog.deleteMany({ where: { id } });
    if (!count) throw AppException.notFound('Log entry');
  }

  async purge(actor: AuthUser, before: string, ctx: RequestContext): Promise<ApiLogPurgeResult> {
    const cutoff = new Date(before);
    if (Number.isNaN(cutoff.getTime())) throw AppException.validation([{ field: 'before', message: 'before must be a valid date' }]);
    if (cutoff.getTime() > Date.now()) throw AppException.businessRule('The cut-off date cannot be in the future', 'before');
    const { count } = await this.prisma.apiRequestLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.LOGS_PURGED,
      actorId: actor.id,
      entityType: 'log',
      entityLabel: 'API request logs',
      metadata: { deleted: count, before: cutoff.toISOString() },
      ipAddress: ctx.ipAddress,
    });
    return { deleted: count };
  }

  async getSettings(): Promise<ApiLogSettings> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: RETENTION_SETTING_KEY } });
    return { retentionDays: parseRetentionDays(row?.value) };
  }

  async updateSettings(actor: AuthUser, settings: ApiLogSettings, ctx: RequestContext): Promise<ApiLogSettings> {
    const previous = await this.getSettings();
    await this.prisma.appSetting.upsert({
      where: { key: RETENTION_SETTING_KEY },
      create: { key: RETENTION_SETTING_KEY, value: settings.retentionDays },
      update: { value: settings.retentionDays },
    });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.LOGS_SETTINGS_UPDATED,
      actorId: actor.id,
      entityType: 'log',
      entityLabel: 'API log retention',
      metadata: { retentionDays: settings.retentionDays, previousRetentionDays: previous.retentionDays },
      ipAddress: ctx.ipAddress,
    });
    return { retentionDays: settings.retentionDays };
  }

  /** Aggregates in the database; every value is bound as a parameter (tagged template), never concatenated. */
  async stats(range: ApiLogRange): Promise<ApiLogStats> {
    const window = statsWindow(range);
    const since = window.from;
    const [summaryRows, methods, routes, series] = await Promise.all([
      this.prisma.$queryRaw<SummaryRow[]>`
        SELECT count(*)::int AS total,
          count(*) FILTER (WHERE status < 300)::int AS s2xx,
          count(*) FILTER (WHERE status >= 300 AND status < 400)::int AS s3xx,
          count(*) FILTER (WHERE status >= 400 AND status < 500)::int AS s4xx,
          count(*) FILTER (WHERE status >= 500)::int AS s5xx,
          count(*) FILTER (WHERE encrypted)::int AS encrypted,
          percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms::float8) AS p50,
          percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms::float8) AS p95,
          percentile_cont(0.99) WITHIN GROUP (ORDER BY duration_ms::float8) AS p99
        FROM api_request_logs
        WHERE created_at >= ${since}`,
      this.prisma.$queryRaw<{ method: string; count: number }[]>`
        SELECT method, count(*)::int AS count
        FROM api_request_logs
        WHERE created_at >= ${since}
        GROUP BY method
        ORDER BY count DESC, method`,
      this.prisma.$queryRaw<{ method: string; route: string; count: number; errors: number; p95: number | null }[]>`
        SELECT method, coalesce(route, path) AS route, count(*)::int AS count,
          count(*) FILTER (WHERE status >= 400)::int AS errors,
          percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms::float8) AS p95
        FROM api_request_logs
        WHERE created_at >= ${since}
        GROUP BY method, coalesce(route, path)
        ORDER BY count DESC, p95 DESC
        LIMIT 8`,
      this.prisma.$queryRaw<{ bucket: string; total: number; errors: number }[]>`
        SELECT to_char(date_trunc(${window.unit}::text, created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS".000Z"') AS bucket,
          count(*)::int AS total,
          count(*) FILTER (WHERE status >= 400)::int AS errors
        FROM api_request_logs
        WHERE created_at >= ${since}
        GROUP BY 1
        ORDER BY 1`,
    ]);

    const s = summaryRows[0] ?? { total: 0, s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0, encrypted: 0, p50: null, p95: null, p99: null };
    const total = Number(s.total);
    const byClass: Record<StatusClass, number> = { '2xx': Number(s.s2xx), '3xx': Number(s.s3xx), '4xx': Number(s.s4xx), '5xx': Number(s.s5xx) };
    return {
      range,
      bucket: window.unit,
      from: window.from.toISOString(),
      to: window.to.toISOString(),
      total,
      clientErrors: byClass['4xx'],
      serverErrors: byClass['5xx'],
      clientErrorRate: ratio(byClass['4xx'], total),
      serverErrorRate: ratio(byClass['5xx'], total),
      encryptedShare: ratio(Number(s.encrypted), total),
      latency: { p50: roundMs(s.p50), p95: roundMs(s.p95), p99: roundMs(s.p99) },
      byStatusClass: STATUS_CLASSES.map((statusClass) => ({ statusClass, count: byClass[statusClass] })),
      byMethod: methods.map((m) => ({ method: m.method, count: Number(m.count) })),
      topRoutes: routes.map((r) => ({ method: r.method, route: r.route, count: Number(r.count), errors: Number(r.errors), p95: roundMs(r.p95) })),
      series: zeroFill(window.buckets, series),
    };
  }

  private buildWhere(query: ApiLogQueryDto): Prisma.ApiRequestLogWhereInput {
    const and: Prisma.ApiRequestLogWhereInput[] = [];
    if (query.method) and.push({ method: query.method });
    if (query.statusClass) and.push({ status: statusClassRange(query.statusClass) });
    if (query.status !== undefined) and.push({ status: query.status });
    if (query.userId) and.push({ userId: query.userId });
    if (query.search) and.push({ path: { contains: query.search, mode: 'insensitive' } });
    if (query.from) and.push({ createdAt: { gte: new Date(query.from) } });
    if (query.to) and.push({ createdAt: { lte: new Date(query.to) } });
    if (query.minDurationMs !== undefined) and.push({ durationMs: { gte: query.minDurationMs } });
    if (query.encrypted) and.push({ encrypted: query.encrypted === 'true' });
    return and.length ? { AND: and } : {};
  }

  private orderBy(query: ApiLogQueryDto): Prisma.ApiRequestLogOrderByWithRelationInput[] {
    const order = query.sortOrder;
    switch (query.sortBy) {
      case 'durationMs':
        return [{ durationMs: order }, { createdAt: 'desc' }];
      case 'status':
        return [{ status: order }, { createdAt: 'desc' }];
      default:
        return [{ createdAt: order }, { id: order }];
    }
  }
}

function toEntry(row: LogRow): ApiRequestLogEntry {
  return {
    id: row.id,
    requestId: row.requestId,
    method: row.method,
    path: row.path,
    route: row.route,
    status: row.status,
    durationMs: row.durationMs,
    encrypted: row.encrypted,
    user: row.user ? toUserRef(row.user) : null,
    ipAddress: row.ipAddress,
    userAgent: row.userAgent,
    createdAt: row.createdAt.toISOString(),
  };
}
