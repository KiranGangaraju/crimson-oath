import { AuthService, LOCKOUT_MS, MAX_FAILED_LOGINS } from './auth.service';
import type { PrismaService } from '../database/prisma.service';
import type { AppConfigService } from '../config/app-config.service';
import type { PasswordService } from './password.service';
import type { SessionsService } from './sessions.service';
import type { VerificationTokensService } from './verification-tokens.service';
import type { MailService } from '../notifications/mail.service';
import type { ActivityLogsService } from '../activity-logs/activity-logs.service';

const ctx = { ipAddress: '127.0.0.1', userAgent: 'jest' };

function setup(user: Record<string, unknown> | null, passwordOk = false) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockResolvedValue({}) },
  };
  const passwords = {
    verify: jest.fn().mockResolvedValue(passwordOk),
    burn: jest.fn().mockResolvedValue(undefined),
    needsRehash: jest.fn().mockReturnValue(false),
  };
  const sessions = { create: jest.fn(), revokeByRefreshToken: jest.fn() };
  const activity = { record: jest.fn() };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    { frontendUrl: 'http://localhost:3000' } as AppConfigService,
    passwords as unknown as PasswordService,
    sessions as unknown as SessionsService,
    {} as VerificationTokensService,
    {} as MailService,
    activity as unknown as ActivityLogsService,
  );
  return { service, prisma, passwords, sessions, activity };
}

const baseUser = {
  id: 'u1',
  passwordHash: 'hash',
  status: 'ACTIVE',
  emailVerifiedAt: new Date(),
  failedLoginCount: 0,
  lockedUntil: null,
  firstName: 'A',
  lastName: 'B',
};

describe('AuthService.login', () => {
  it('spends equivalent hashing work for unknown accounts and reveals nothing', async () => {
    const { service, passwords } = setup(null);
    await expect(service.login({ email: 'x@y.z', password: 'p' }, ctx)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(passwords.burn).toHaveBeenCalledWith('p');
  });

  it('counts failures and locks the account at the threshold', async () => {
    const { service, prisma, activity } = setup({ ...baseUser, failedLoginCount: MAX_FAILED_LOGINS - 1 });
    const before = Date.now();
    await expect(service.login({ email: 'x@y.z', password: 'bad' }, ctx)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.failedLoginCount).toBe(0);
    expect(data.lockedUntil.getTime()).toBeGreaterThanOrEqual(before + LOCKOUT_MS);
    expect(activity.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'auth.locked' }));
  });

  it('refuses locked accounts without verifying the password', async () => {
    const { service, passwords } = setup({ ...baseUser, lockedUntil: new Date(Date.now() + 60_000) }, true);
    await expect(service.login({ email: 'x@y.z', password: 'good' }, ctx)).rejects.toMatchObject({ code: 'ACCOUNT_LOCKED' });
    expect(passwords.verify).not.toHaveBeenCalled();
  });

  it('only reveals deactivation or unverified status after a correct password', async () => {
    await expect(setup({ ...baseUser, status: 'DEACTIVATED' }, true).service.login({ email: 'x', password: 'good' }, ctx)).rejects.toMatchObject({
      code: 'ACCOUNT_DEACTIVATED',
    });
    await expect(setup({ ...baseUser, emailVerifiedAt: null }, true).service.login({ email: 'x', password: 'good' }, ctx)).rejects.toMatchObject({
      code: 'EMAIL_NOT_VERIFIED',
    });
    await expect(setup({ ...baseUser, status: 'DEACTIVATED' }, false).service.login({ email: 'x', password: 'bad' }, ctx)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });
});
