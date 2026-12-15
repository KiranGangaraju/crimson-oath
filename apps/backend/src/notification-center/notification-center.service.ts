import { Injectable, Logger } from '@nestjs/common';
import type { NotificationType } from '@vellum/shared';
import { PrismaService } from '../database/prisma.service';
import { AppConfigService } from '../config/app-config.service';
import { MailService } from '../notifications/mail.service';
import { mailTemplates } from '../notifications/mail.templates';

export interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string | null;
  /** App-relative link, e.g. `/projects/<id>?task=<id>`. */
  link?: string | null;
  actorId?: string | null;
}

/**
 * Single entry point other modules use to notify people. Respects each recipient's preferences, never notifies
 * the actor about their own action, and never fails the business operation that triggered it.
 */
@Injectable()
export class NotificationCenterService {
  private readonly logger = new Logger(NotificationCenterService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: AppConfigService,
  ) {}

  async notify(input: NotifyInput | NotifyInput[]): Promise<void> {
    const all = (Array.isArray(input) ? input : [input]).filter((n) => n.userId !== n.actorId);
    if (all.length === 0) return;
    try {
      const prefs = await this.prisma.notificationPreference.findMany({
        where: { OR: all.map((n) => ({ userId: n.userId, type: n.type })) },
      });
      const prefFor = (n: NotifyInput) => prefs.find((p) => p.userId === n.userId && p.type === n.type);
      const inApp = all.filter((n) => prefFor(n)?.inApp ?? true);
      const email = all.filter((n) => prefFor(n)?.email ?? false);

      if (inApp.length) {
        await this.prisma.notification.createMany({
          data: inApp.map((n) => ({
            userId: n.userId,
            type: n.type,
            title: n.title.slice(0, 160),
            body: n.body?.slice(0, 1000) ?? null,
            link: n.link?.slice(0, 300) ?? null,
            actorId: n.actorId ?? null,
          })),
        });
      }
      if (email.length) {
        const users = await this.prisma.user.findMany({
          where: { id: { in: email.map((n) => n.userId) }, status: 'ACTIVE' },
          select: { id: true, email: true, firstName: true },
        });
        await Promise.all(
          email.flatMap((n) => {
            const user = users.find((u) => u.id === n.userId);
            if (!user) return [];
            const url = n.link ? `${this.config.frontendUrl}${n.link}` : null;
            return [this.mail.send(user.email, mailTemplates.notification(user.firstName, n.title, n.body ?? null, url))];
          }),
        );
      }
    } catch (error) {
      this.logger.error({ message: 'Failed to deliver notifications', count: all.length }, (error as Error).stack);
    }
  }
}
