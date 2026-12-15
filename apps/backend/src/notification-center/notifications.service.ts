import { Injectable } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  NOTIFICATION_TYPES,
  type BroadcastResult,
  type NotificationItem,
  type NotificationPreferenceRow,
  type NotificationType,
  type NotificationsDeleted,
  type NotificationsUpdated,
  type UnreadCount,
} from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { paginated, skipTake, type Paginated } from '../common/utils/pagination';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { toUserRef, userRefSelect } from '../users/user.mapper';
import { NotificationCenterService } from './notification-center.service';
import { mergePreferences, preferenceProblems } from './notification.rules';
import type {
  BroadcastDto,
  ClearNotificationsQueryDto,
  NotificationQueryDto,
  UpdatePreferencesDto,
} from './dto/notifications.dto';

const itemInclude = { actor: { select: userRefSelect } } satisfies Prisma.NotificationInclude;
type ItemRecord = Prisma.NotificationGetPayload<{ include: typeof itemInclude }>;

/** Recipients per notify() call, so a large workspace does not produce one enormous query. */
const BROADCAST_BATCH = 500;

export function toNotificationItem(row: ItemRecord): NotificationItem {
  const actor = row.actor ? toUserRef(row.actor) : null;
  return {
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    body: row.body,
    link: row.link,
    // Only what the UI shows: a notification never reveals the actor's email address.
    actor: actor ? { id: actor.id, fullName: actor.fullName, avatarUrl: actor.avatarUrl } : null,
    read: row.readAt !== null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The signed-in person's own inbox. Every query is scoped by userId, so ids of other people's rows act as 404s. */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly center: NotificationCenterService,
    private readonly activity: ActivityLogsService,
  ) {}

  async list(user: AuthUser, query: NotificationQueryDto): Promise<Paginated<NotificationItem>> {
    const where: Prisma.NotificationWhereInput = { userId: user.id };
    if (query.status === 'unread') where.readAt = null;
    if (query.status === 'read') where.readAt = { not: null };
    if (query.type) where.type = query.type;
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { body: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const [total, rows] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        include: itemInclude,
        orderBy: [{ createdAt: query.sortOrder }, { id: query.sortOrder }],
        ...skipTake(query.page, query.pageSize),
      }),
    ]);
    return paginated(rows.map(toNotificationItem), total, query.page, query.pageSize);
  }

  async unreadCount(user: AuthUser): Promise<UnreadCount> {
    return { count: await this.prisma.notification.count({ where: { userId: user.id, readAt: null } }) };
  }

  async mark(user: AuthUser, id: string, read: boolean): Promise<NotificationItem> {
    const existing = await this.prisma.notification.findFirst({ where: { id, userId: user.id }, select: { readAt: true } });
    if (!existing) throw AppException.notFound('Notification');
    // Keep the original read time when it is already read.
    const readAt = read ? (existing.readAt ?? new Date()) : null;
    const row = await this.prisma.notification.update({ where: { id }, data: { readAt }, include: itemInclude });
    return toNotificationItem(row);
  }

  async readAll(user: AuthUser): Promise<NotificationsUpdated> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: count };
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const { count } = await this.prisma.notification.deleteMany({ where: { id, userId: user.id } });
    if (count === 0) throw AppException.notFound('Notification');
  }

  async clear(user: AuthUser, query: ClearNotificationsQueryDto): Promise<NotificationsDeleted> {
    const where: Prisma.NotificationWhereInput = { userId: user.id };
    if (query.status === 'read') where.readAt = { not: null };
    const { count } = await this.prisma.notification.deleteMany({ where });
    return { deleted: count };
  }

  async preferences(user: AuthUser): Promise<NotificationPreferenceRow[]> {
    const stored = await this.prisma.notificationPreference.findMany({ where: { userId: user.id } });
    return mergePreferences(stored);
  }

  async replacePreferences(user: AuthUser, dto: UpdatePreferencesDto): Promise<NotificationPreferenceRow[]> {
    const problems = preferenceProblems(dto.preferences);
    if (problems.length) throw AppException.validation(problems);
    await this.prisma.$transaction([
      this.prisma.notificationPreference.deleteMany({ where: { userId: user.id } }),
      this.prisma.notificationPreference.createMany({
        data: dto.preferences.map((p) => ({ userId: user.id, type: p.type, inApp: p.inApp, email: p.email })),
      }),
    ]);
    return this.preferences(user);
  }

  async broadcast(sender: AuthUser, dto: BroadcastDto, ctx: RequestContext): Promise<BroadcastResult> {
    const recipients = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', id: { not: sender.id } },
      select: { id: true },
    });
    const link = dto.link ? dto.link : null;
    for (let i = 0; i < recipients.length; i += BROADCAST_BATCH) {
      await this.center.notify(
        recipients.slice(i, i + BROADCAST_BATCH).map((r) => ({
          userId: r.id,
          type: NOTIFICATION_TYPES.ANNOUNCEMENT,
          title: dto.title,
          body: dto.body,
          link,
          actorId: sender.id,
        })),
      );
    }
    await this.activity.record({
      action: ACTIVITY_ACTIONS.NOTIFICATION_BROADCAST,
      actorId: sender.id,
      entityType: 'notification',
      entityLabel: dto.title,
      metadata: { recipients: recipients.length, link },
      ipAddress: ctx.ipAddress,
    });
    return { recipients: recipients.length };
  }
}
