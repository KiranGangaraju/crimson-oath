import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  ERROR_CODES,
  SYSTEM_ROLES,
  type CurrentUser,
  type Permission,
  passwordIssues,
} from '@vellum/shared';
import { PrismaService } from '../database/prisma.service';
import { AppConfigService } from '../config/app-config.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { MailService } from '../notifications/mail.service';
import { mailTemplates } from '../notifications/mail.templates';
import { toUserDetail, userSummaryInclude } from '../users/user.mapper';
import { PasswordService } from './password.service';
import { SessionsService, type IssuedTokens } from './sessions.service';
import { TokenPurpose, VerificationTokensService } from './verification-tokens.service';
import type { ChangePasswordDto, LoginDto, RegisterDto, ResetPasswordDto } from './dto/auth.dto';

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionsService,
    private readonly tokens: VerificationTokensService,
    private readonly mail: MailService,
    private readonly activity: ActivityLogsService,
  ) {}

  /** Always resolves identically so the endpoint cannot be used to discover registered emails. */
  async register(dto: RegisterDto, ctx: RequestContext): Promise<void> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true, firstName: true, emailVerifiedAt: true, passwordHash: true, status: true },
    });
    const passwordHash = await this.passwords.hash(dto.password);

    // Someone who signed up but never confirmed gets a fresh verification link (the response is the
    // same either way, so this reveals nothing). Invited accounts without a password are excluded.
    if (existing && !existing.emailVerifiedAt && existing.passwordHash && existing.status === 'PENDING') {
      await this.resendVerification(dto.email);
      return;
    }
    if (existing) {
      await this.mail.send(
        dto.email,
        mailTemplates.accountExists(existing.firstName, this.link('/login'), this.link('/forgot-password')),
      );
      return;
    }

    const role = await this.prisma.role.findUniqueOrThrow({ where: { key: SYSTEM_ROLES.MEMBER }, select: { id: true } });
    const { user, token } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          firstName: dto.firstName,
          lastName: dto.lastName,
          passwordHash,
          passwordChangedAt: new Date(),
          roleId: role.id,
          status: 'PENDING',
        },
        select: { id: true, firstName: true, lastName: true, email: true },
      });
      const token = await this.tokens.issue(user.id, TokenPurpose.EMAIL_VERIFICATION, tx);
      await this.activity.record(
        { action: ACTIVITY_ACTIONS.AUTH_REGISTER, actorId: user.id, entityType: 'user', entityId: user.id, entityLabel: `${user.firstName} ${user.lastName}`, ipAddress: ctx.ipAddress },
        tx,
      );
      return { user, token };
    });
    await this.mail.send(user.email, mailTemplates.verifyEmail(user.firstName, this.link('/verify-email', token)));
  }

  async verifyEmail(token: string, ctx: RequestContext): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const record = await this.tokens.consume(token, [TokenPurpose.EMAIL_VERIFICATION], tx);
      await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
      await tx.user.updateMany({ where: { id: record.userId, status: 'PENDING' }, data: { status: 'ACTIVE' } });
      await this.activity.record(
        { action: ACTIVITY_ACTIONS.AUTH_EMAIL_VERIFIED, actorId: record.userId, entityType: 'user', entityId: record.userId, ipAddress: ctx.ipAddress },
        tx,
      );
    });
  }

  async resendVerification(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, firstName: true, emailVerifiedAt: true, status: true },
    });
    if (!user || user.emailVerifiedAt || user.status === 'DEACTIVATED') return;
    const token = await this.tokens.issue(user.id, TokenPurpose.EMAIL_VERIFICATION);
    await this.mail.send(email, mailTemplates.verifyEmail(user.firstName, this.link('/verify-email', token)));
  }

  async login(dto: LoginDto, ctx: RequestContext, previousRefreshToken?: string): Promise<{ tokens: IssuedTokens; user: CurrentUser }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: {
        id: true,
        passwordHash: true,
        status: true,
        emailVerifiedAt: true,
        failedLoginCount: true,
        lockedUntil: true,
        firstName: true,
        lastName: true,
      },
    });

    if (!user) {
      await this.passwords.burn(dto.password);
      throw this.invalidCredentials();
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.passwords.burn(dto.password);
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        ERROR_CODES.ACCOUNT_LOCKED,
        `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'} or reset your password.`,
      );
    }

    const valid = await this.passwords.verify(user.passwordHash, dto.password);
    if (!valid) {
      await this.registerFailedLogin(user.id, user.failedLoginCount, ctx);
      throw this.invalidCredentials();
    }

    if (user.status === 'DEACTIVATED') {
      throw new AppException(HttpStatus.FORBIDDEN, ERROR_CODES.ACCOUNT_DEACTIVATED, 'This account has been deactivated. Contact your administrator.');
    }
    if (!user.emailVerifiedAt) {
      throw new AppException(HttpStatus.FORBIDDEN, ERROR_CODES.EMAIL_NOT_VERIFIED, 'Verify your email address before signing in.');
    }

    // Session fixation defence: a pre-existing session on this browser is always replaced.
    await this.sessions.revokeByRefreshToken(previousRefreshToken);

    const rehash = user.passwordHash && this.passwords.needsRehash(user.passwordHash) ? await this.passwords.hash(dto.password) : undefined;
    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(), ...(rehash ? { passwordHash: rehash } : {}) },
    });
    const tokens = await this.sessions.create(user.id, ctx);
    await this.activity.record({
      action: ACTIVITY_ACTIONS.AUTH_LOGIN,
      actorId: user.id,
      entityType: 'session',
      entityId: tokens.sessionId,
      ipAddress: ctx.ipAddress,
    });
    return { tokens, user: await this.currentUser(user.id) };
  }

  private async registerFailedLogin(userId: string, previousFailures: number, ctx: RequestContext): Promise<void> {
    const failures = previousFailures + 1;
    const locked = failures >= MAX_FAILED_LOGINS;
    await this.prisma.user.update({
      where: { id: userId },
      data: locked ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCKOUT_MS) } : { failedLoginCount: failures },
    });
    await this.activity.record({
      action: locked ? ACTIVITY_ACTIONS.AUTH_LOCKED : ACTIVITY_ACTIONS.AUTH_LOGIN_FAILED,
      actorId: userId,
      entityType: 'user',
      entityId: userId,
      metadata: { attempt: failures },
      ipAddress: ctx.ipAddress,
    });
  }

  async logout(refreshToken: string | undefined, ctx: RequestContext): Promise<void> {
    const userId = await this.sessions.revokeByRefreshToken(refreshToken);
    if (userId) await this.activity.record({ action: ACTIVITY_ACTIONS.AUTH_LOGOUT, actorId: userId, ipAddress: ctx.ipAddress });
  }

  /** Always resolves identically; only existing, non-deactivated accounts receive an email. */
  async forgotPassword(email: string, ctx: RequestContext): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, firstName: true, status: true },
    });
    if (!user || user.status === 'DEACTIVATED') return;
    const token = await this.tokens.issue(user.id, TokenPurpose.PASSWORD_RESET);
    await this.activity.record({ action: ACTIVITY_ACTIONS.AUTH_PASSWORD_RESET_REQUESTED, actorId: user.id, ipAddress: ctx.ipAddress });
    await this.mail.send(email, mailTemplates.resetPassword(user.firstName, this.link('/reset-password', token)));
  }

  async inspectResetToken(token: string): Promise<{ purpose: 'reset' | 'invitation'; firstName: string; email: string }> {
    const record = await this.tokens.peek(token, [TokenPurpose.PASSWORD_RESET, TokenPurpose.INVITATION]);
    if (!record) throw this.tokens.invalid();
    return {
      purpose: record.purpose === TokenPurpose.INVITATION ? 'invitation' : 'reset',
      firstName: record.user.firstName,
      email: record.user.email,
    };
  }

  async resetPassword(dto: ResetPasswordDto, ctx: RequestContext): Promise<void> {
    const record = await this.tokens.peek(dto.token, [TokenPurpose.PASSWORD_RESET, TokenPurpose.INVITATION]);
    if (!record) throw this.tokens.invalid();
    const issues = passwordIssues(dto.password, record.user.email);
    if (issues.length) throw AppException.validation([{ field: 'password', message: issues[0] }]);

    const passwordHash = await this.passwords.hash(dto.password);
    await this.prisma.$transaction(async (tx) => {
      const consumed = await this.tokens.consume(dto.token, [TokenPurpose.PASSWORD_RESET, TokenPurpose.INVITATION], tx);
      const isInvite = consumed.purpose === TokenPurpose.INVITATION;
      const user = await tx.user.findUniqueOrThrow({ where: { id: consumed.userId }, select: { status: true, emailVerifiedAt: true } });
      if (user.status === 'DEACTIVATED') throw this.tokens.invalid();
      await tx.user.update({
        where: { id: consumed.userId },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
          // Following an emailed link proves control of the inbox.
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          ...(isInvite || user.status === 'PENDING' ? { status: 'ACTIVE' } : {}),
        },
      });
      await tx.session.updateMany({ where: { userId: consumed.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.activity.record(
        { action: ACTIVITY_ACTIONS.AUTH_PASSWORD_RESET, actorId: consumed.userId, metadata: { via: isInvite ? 'invitation' : 'reset' }, ipAddress: ctx.ipAddress },
        tx,
      );
    });
  }

  async changePassword(user: AuthUser, dto: ChangePasswordDto, ctx: RequestContext): Promise<void> {
    const record = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true, email: true, firstName: true },
    });
    if (!(await this.passwords.verify(record.passwordHash, dto.currentPassword))) {
      throw AppException.validation([{ field: 'currentPassword', message: 'Current password is incorrect' }], 'Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw AppException.validation([{ field: 'newPassword', message: 'New password must differ from your current password' }]);
    }
    const issues = passwordIssues(dto.newPassword, record.email);
    if (issues.length) throw AppException.validation([{ field: 'newPassword', message: issues[0] }]);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await this.passwords.hash(dto.newPassword), passwordChangedAt: new Date() },
    });
    await this.sessions.revokeAll(user.id, user.sessionId);
    await this.activity.record({ action: ACTIVITY_ACTIONS.AUTH_PASSWORD_CHANGED, actorId: user.id, ipAddress: ctx.ipAddress });
    await this.mail.send(record.email, mailTemplates.passwordChanged(record.firstName));
  }

  async currentUser(userId: string): Promise<CurrentUser> {
    const [user, documentCount] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: {
          ...userSummaryInclude,
          role: {
            select: { id: true, key: true, name: true, permissions: { select: { permission: { select: { key: true } } } } },
          },
        },
      }),
      this.prisma.document.count({ where: { ownerId: userId } }),
    ]);
    const { permissions, ...role } = user.role;
    return {
      ...toUserDetail({ ...user, role }, documentCount),
      permissions: permissions.map((p) => p.permission.key as Permission).sort(),
    };
  }

  /** Builds a frontend link with the secret in the URL fragment, which browsers never send to servers. */
  private link(path: string, token?: string): string {
    return `${this.config.frontendUrl}${path}${token ? `#token=${token}` : ''}`;
  }

  private invalidCredentials(): AppException {
    return new AppException(HttpStatus.UNAUTHORIZED, ERROR_CODES.INVALID_CREDENTIALS, 'Incorrect email or password');
  }
}
