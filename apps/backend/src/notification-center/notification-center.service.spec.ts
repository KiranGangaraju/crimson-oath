import type { AppConfigService } from '../config/app-config.service';
import type { PrismaService } from '../database/prisma.service';
import type { MailService } from '../notifications/mail.service';
import { NotificationCenterService, type NotifyInput } from './notification-center.service';

interface StubPreference {
  userId: string;
  type: string;
  inApp: boolean;
  email: boolean;
}

function setup(preferences: StubPreference[] = []) {
  const created: unknown[] = [];
  const sent: { to: string }[] = [];
  const prisma = {
    notificationPreference: { findMany: jest.fn(() => Promise.resolve(preferences)) },
    notification: {
      createMany: jest.fn(({ data }: { data: unknown[] }) => {
        created.push(...data);
        return Promise.resolve({ count: data.length });
      }),
    },
    user: {
      findMany: jest.fn(({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(where.id.in.map((id) => ({ id, email: `${id}@vellum.test`, firstName: id }))),
      ),
    },
  };
  const mail = {
    send: jest.fn((to: string) => {
      sent.push({ to });
      return Promise.resolve();
    }),
  };
  const config = { frontendUrl: 'http://app.test' };
  const service = new NotificationCenterService(
    prisma as unknown as PrismaService,
    mail as unknown as MailService,
    config as unknown as AppConfigService,
  );
  return { service, prisma, mail, created, sent };
}

const base: NotifyInput = { userId: 'u1', type: 'task.assigned', title: 'Task assigned', link: '/projects/p1', actorId: 'actor' };

describe('NotificationCenterService.notify', () => {
  it('never notifies the actor about their own action', async () => {
    const { service, prisma, created } = setup();
    await service.notify({ ...base, userId: 'actor' });
    expect(prisma.notificationPreference.findMany).not.toHaveBeenCalled();
    expect(created).toHaveLength(0);

    await service.notify([{ ...base, userId: 'actor' }, base]);
    expect(created).toEqual([expect.objectContaining({ userId: 'u1', actorId: 'actor' })]);
  });

  it('delivers in-app only by default', async () => {
    const { service, created, mail } = setup();
    await service.notify(base);
    expect(created).toEqual([
      { userId: 'u1', type: 'task.assigned', title: 'Task assigned', body: null, link: '/projects/p1', actorId: 'actor' },
    ]);
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('honours per-type preferences for in-app and email', async () => {
    const { service, created, sent, mail } = setup([
      { userId: 'u1', type: 'task.assigned', inApp: false, email: true },
      { userId: 'u2', type: 'task.assigned', inApp: true, email: true },
      { userId: 'u3', type: 'document.shared', inApp: false, email: false },
    ]);
    await service.notify([base, { ...base, userId: 'u2' }, { ...base, userId: 'u3' }]);
    expect(created.map((n) => (n as { userId: string }).userId)).toEqual(['u2', 'u3']);
    expect(sent.map((s) => s.to).sort()).toEqual(['u1@vellum.test', 'u2@vellum.test']);
    expect(mail.send).toHaveBeenCalledWith('u1@vellum.test', expect.anything());
  });

  it('truncates oversized fields to the column limits', async () => {
    const { service, created } = setup();
    await service.notify({ ...base, title: 't'.repeat(500), body: 'b'.repeat(5000) });
    const row = created[0] as { title: string; body: string };
    expect(row.title).toHaveLength(160);
    expect(row.body).toHaveLength(1000);
  });

  it('swallows delivery failures so the triggering operation still succeeds', async () => {
    const { service, prisma } = setup();
    prisma.notification.createMany.mockImplementationOnce(() => Promise.reject(new Error('db down')));
    jest.spyOn((service as unknown as { logger: { error: () => void } }).logger, 'error').mockImplementation(() => undefined);
    await expect(service.notify(base)).resolves.toBeUndefined();
  });
});
