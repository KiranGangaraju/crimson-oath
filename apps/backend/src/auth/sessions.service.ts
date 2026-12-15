import { HttpStatus, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ACTIVITY_ACTIONS, ERROR_CODES, type Permission, type SessionInfo } from '@vellum/shared';
import { PrismaService } from '../database/prisma.service';
import { AppConfigService } from '../config/app-config.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { randomToken, sha256 } from '../common/utils/crypto';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  sessionId: string;
}

interface AccessPayload {
  sub: string;
  sid: string;
}

/** Grace window in which a just-rotated refresh token is treated as a concurrent request, not theft. */
const ROTATION_GRACE_MS = 30_000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const RETENTION_MS = 7 * 24 * 3600 * 1000;

@Injectable()
export class SessionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionsService.name);
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    private readonly activity: ActivityLogsService,
  ) {}

  onModuleInit(): void {
    if (this.config.isTest) return;
    this.cleanupTimer = setInterval(() => void this.purgeExpired(), CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  async create(userId: string, ctx: RequestContext): Promise<IssuedTokens> {
    const refreshToken = randomToken(48);
    const refreshExpiresAt = new Date(Date.now() + this.config.refreshTokenTtlDays * 86_400_000);
    const session = await this.prisma.session.create({
      data: {
        userId,
        tokenHash: sha256(refreshToken),
        expiresAt: refreshExpiresAt,
        userAgent: ctx.userAgent,
        ipAddress: ctx.ipAddress,
      },
      select: { id: true },
    });
    return { accessToken: await this.signAccess(userId, session.id), refreshToken, refreshExpiresAt, sessionId: session.id };
  }

  /** Rotates the refresh token. Reuse of an already-rotated token revokes the whole session. */
  async rotate(refreshToken: string | undefined, ctx: RequestContext): Promise<IssuedTokens> {
    if (!refreshToken || refreshToken.length > 128) throw AppException.unauthenticated('Session expired');
    const hash = sha256(refreshToken);
    const now = new Date();

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hash },
      select: { id: true, userId: true, expiresAt: true, revokedAt: true, user: { select: { status: true } } },
    });

    if (!session) {
      await this.handleUnknownToken(hash, ctx);
      throw AppException.unauthenticated('Session expired');
    }
    if (session.revokedAt || session.expiresAt <= now || session.user.status !== 'ACTIVE') {
      throw AppException.unauthenticated('Session expired');
    }

    const nextToken = randomToken(48);
    const updated = await this.prisma.session.updateMany({
      where: { id: session.id, tokenHash: hash, revokedAt: null },
      data: {
        tokenHash: sha256(nextToken),
        previousTokenHash: hash,
        rotatedAt: now,
        lastUsedAt: now,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
      },
    });
    if (updated.count === 0) {
      throw new AppException(HttpStatus.CONFLICT, ERROR_CODES.REFRESH_RACE, 'Session was refreshed concurrently; retry the request');
    }
    return {
      accessToken: await this.signAccess(session.userId, session.id),
      refreshToken: nextToken,
      refreshExpiresAt: session.expiresAt,
      sessionId: session.id,
    };
  }

  private async handleUnknownToken(hash: string, ctx: RequestContext): Promise<void> {
    const previous = await this.prisma.session.findUnique({
      where: { previousTokenHash: hash },
      select: { id: true, userId: true, rotatedAt: true, revokedAt: true },
    });
    if (!previous || previous.revokedAt) return;
    if (previous.rotatedAt && Date.now() - previous.rotatedAt.getTime() < ROTATION_GRACE_MS) {
      throw new AppException(HttpStatus.CONFLICT, ERROR_CODES.REFRESH_RACE, 'Session was refreshed concurrently; retry the request');
    }
    await this.prisma.session.update({ where: { id: previous.id }, data: { revokedAt: new Date() } });
    this.logger.warn({ message: 'Refresh token reuse detected; session revoked', sessionId: previous.id });
    await this.activity.record({
      action: ACTIVITY_ACTIONS.AUTH_TOKEN_REUSE,
      actorId: previous.userId,
      entityType: 'session',
      entityId: previous.id,
      ipAddress: ctx.ipAddress,
    });
  }

  /** Resolves an access token into the authenticated principal, re-checking session and account state. */
  async authenticate(accessToken: string): Promise<AuthUser> {
    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(accessToken, {
        algorithms: ['HS256'],
        issuer: 'vellum',
        audience: 'vellum-api',
      });
    } catch (error) {
      const expired = (error as Error).name === 'TokenExpiredError';
      throw AppException.unauthenticated(
        expired ? 'Access token expired' : 'Invalid credentials',
        expired ? ERROR_CODES.TOKEN_EXPIRED : ERROR_CODES.UNAUTHENTICATED,
      );
    }

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: {
          select: {
            id: true,
            email: true,
            status: true,
            emailVerifiedAt: true,
            role: { select: { key: true, permissions: { select: { permission: { select: { key: true } } } } } },
          },
        },
      },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      session.user.status !== 'ACTIVE' ||
      !session.user.emailVerifiedAt
    ) {
      throw AppException.unauthenticated('Session is no longer valid');
    }

    return {
      id: session.user.id,
      email: session.user.email,
      sessionId: payload.sid,
      roleKey: session.user.role.key,
      permissions: new Set(session.user.role.permissions.map((p) => p.permission.key as Permission)),
    };
  }

  async list(userId: string, currentSessionId: string): Promise<SessionInfo[]> {
    const sessions = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      take: 50,
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, lastUsedAt: true, expiresAt: true },
    });
    return sessions.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      lastUsedAt: s.lastUsedAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      current: s.id === currentSessionId,
    }));
  }

  async revoke(userId: string, sessionId: string): Promise<boolean> {
    const result = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count > 0;
  }

  async revokeByRefreshToken(refreshToken: string | undefined): Promise<string | null> {
    if (!refreshToken || refreshToken.length > 128) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      select: { id: true, userId: true, revokedAt: true },
    });
    if (!session || session.revokedAt) return null;
    await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    return session.userId;
  }

  async revokeAll(userId: string, exceptSessionId?: string): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  private signAccess(userId: string, sessionId: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId, sid: sessionId } satisfies AccessPayload);
  }

  async purgeExpired(): Promise<void> {
    const cutoff = new Date(Date.now() - RETENTION_MS);
    try {
      await this.prisma.session.deleteMany({
        where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] },
      });
      await this.prisma.verificationToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }] },
      });
    } catch (error) {
      this.logger.error({ message: 'Session cleanup failed' }, (error as Error).stack);
    }
  }
}
