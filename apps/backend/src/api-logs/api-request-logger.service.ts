import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { parseRetentionDays, RETENTION_SETTING_KEY } from './api-logs.utils';

/** One captured request. Deliberately metadata only: no bodies, query values or headers beyond the user agent. */
export interface ApiRequestLogInput {
  requestId: string;
  method: string;
  path: string;
  route: string | null;
  status: number;
  durationMs: number;
  encrypted: boolean;
  userId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

type LogDb = Pick<PrismaService, 'apiRequestLog' | 'user' | 'appSetting'>;

/**
 * Buffers request logs in memory and writes them in batches, so logging adds no database round trip to a
 * request. Writes are best effort: failures are logged and never reach the response.
 */
@Injectable()
export class ApiRequestLogger implements OnModuleInit, OnModuleDestroy {
  static readonly FLUSH_INTERVAL_MS = 2_000;
  static readonly MAX_BATCH = 200;
  static readonly PURGE_INTERVAL_MS = 3_600_000;
  /** Upper bound on queued entries if the database is unavailable for a long time. */
  static readonly MAX_QUEUED = 10_000;

  private readonly logger = new Logger(ApiRequestLogger.name);
  private buffer: ApiRequestLogInput[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private purgeTimer: NodeJS.Timeout | null = null;
  private writing: Promise<void> = Promise.resolve();
  private dropped = 0;

  constructor(private readonly prisma: PrismaService) {}

  private get db(): LogDb {
    return this.prisma;
  }

  onModuleInit(): void {
    this.purgeTimer = setInterval(() => void this.purgeExpired(), ApiRequestLogger.PURGE_INTERVAL_MS);
    this.purgeTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.purgeTimer) clearInterval(this.purgeTimer);
    this.purgeTimer = null;
    await this.flush();
  }

  get pending(): number {
    return this.buffer.length;
  }

  enqueue(entry: ApiRequestLogInput): void {
    if (this.buffer.length >= ApiRequestLogger.MAX_QUEUED) {
      this.dropped++;
      return;
    }
    this.buffer.push(entry);
    if (this.buffer.length >= ApiRequestLogger.MAX_BATCH) {
      void this.flush();
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => void this.flush(), ApiRequestLogger.FLUSH_INTERVAL_MS);
      this.flushTimer.unref();
    }
  }

  /** Writes everything buffered so far. Resolves once this and every earlier batch has been attempted. */
  flush(): Promise<void> {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    while (this.buffer.length) {
      const batch = this.buffer.splice(0, ApiRequestLogger.MAX_BATCH);
      this.writing = this.writing.then(() => this.write(batch));
    }
    if (this.dropped) {
      this.logger.warn({ message: 'API request logs dropped while the database was unavailable', count: this.dropped });
      this.dropped = 0;
    }
    return this.writing;
  }

  /** Deletes rows older than the configured retention period. Returns the number removed. */
  async purgeExpired(now: Date = new Date()): Promise<number> {
    try {
      const setting = await this.db.appSetting.findUnique({ where: { key: RETENTION_SETTING_KEY } });
      const days = parseRetentionDays(setting?.value);
      const cutoff = new Date(now.getTime() - days * 86_400_000);
      const { count } = await this.db.apiRequestLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
      return count;
    } catch (error) {
      this.logger.error({ message: 'Failed to purge expired API request logs' }, (error as Error).stack);
      return 0;
    }
  }

  private async write(batch: ApiRequestLogInput[]): Promise<void> {
    try {
      await this.db.apiRequestLog.createMany({ data: batch });
    } catch (error) {
      try {
        // The most likely cause is a user deleted mid-request (foreign key): keep the rows, drop the stale link.
        const ids = [...new Set(batch.map((e) => e.userId).filter((id): id is string => Boolean(id)))];
        if (!ids.length) throw error;
        const known = new Set((await this.db.user.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((u) => u.id));
        if (known.size === ids.length) throw error;
        await this.db.apiRequestLog.createMany({
          data: batch.map((e) => (e.userId && !known.has(e.userId) ? { ...e, userId: null } : e)),
        });
      } catch (retryError) {
        this.logger.error({ message: 'Failed to write API request logs', count: batch.length }, (retryError as Error).stack);
      }
    }
  }
}
