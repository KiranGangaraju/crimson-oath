import { Injectable } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  SYSTEM_ROLES,
  type Permission,
  type UserDetail,
  type UserRef,
  type UserSummary,
} from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { paginated, skipTake, type Paginated } from '../common/utils/pagination';
import { blankToNull } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { MailService } from '../notifications/mail.service';
import { mailTemplates } from '../notifications/mail.templates';
import { StorageService } from '../storage/storage.service';
import { SessionsService } from '../auth/sessions.service';
import { TokenPurpose, VerificationTokensService } from '../auth/verification-tokens.service';
import { AppConfigService } from '../config/app-config.service';
import { assertCanGrant } from '../roles/role-policy';
import { toUserDetail, toUserRef, toUserSummary, userRefSelect, userSummaryInclude } from './user.mapper';
import type { CreateUserDto, DirectoryQueryDto, UpdateUserDto, UserQueryDto } from './dto/users.dto';

const SORT: Record<UserQueryDto['sortBy'], (o: Prisma.SortOrder) => Prisma.UserOrderByWithRelationInput[]> = {
  name: (o) => [{ firstName: o }, { lastName: o }],
  email: (o) => [{ email: o }],
  createdAt: (o) => [{ createdAt: o }],
  lastLoginAt: (o) => [{ lastLoginAt: { sort: o, nulls: 'last' } }],
  status: (o) => [{ status: o }, { createdAt: 'desc' }],
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly activity: ActivityLogsService,
    private readonly mail: MailService,
    private readonly storage: StorageService,
    private readonly sessions: SessionsService,
    private readonly tokens: VerificationTokensService,
  ) {}

  async list(query: UserQueryDto): Promise<Paginated<UserSummary>> {
    const where: Prisma.UserWhereInput = {
      ...(query.roleId ? { roleId: query.roleId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { OR: this.searchFilter(query.search) } : {}),
    };
    const [total, users] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        include: userSummaryInclude,
        orderBy: [...SORT[query.sortBy](query.sortOrder), { id: 'asc' }],
        ...skipTake(query.page, query.pageSize),
      }),
    ]);
    return paginated(users.map(toUserSummary), total, query.page, query.pageSize);
  }

  /** Minimal directory for choosing share recipients; available to anyone who can upload. */
  async directory(actor: AuthUser, query: DirectoryQueryDto): Promise<UserRef[]> {
    const users = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        id: { not: actor.id },
        ...(query.search ? { OR: this.searchFilter(query.search) } : {}),
      },
      select: userRefSelect,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: 20,
    });
    return users.map(toUserRef);
  }

  async get(id: string): Promise<UserDetail> {
    const [user, documentCount] = await Promise.all([
      this.prisma.user.findUnique({ where: { id }, include: userSummaryInclude }),
      this.prisma.document.count({ where: { ownerId: id } }),
    ]);
    if (!user) throw AppException.notFound('User');
    return toUserDetail(user, documentCount);
  }

  async create(actor: AuthUser, dto: CreateUserDto, ctx: RequestContext): Promise<UserSummary> {
    await this.assertRoleGrantable(actor, dto.roleId);
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (existing) throw AppException.conflict('A user with this email already exists', 'email');

    const inviter = await this.prisma.user.findUniqueOrThrow({ where: { id: actor.id }, select: { firstName: true, lastName: true } });
    const { user, token } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          firstName: dto.firstName,
          lastName: dto.lastName,
          jobTitle: blankToNull(dto.jobTitle),
          department: blankToNull(dto.department),
          roleId: dto.roleId,
          status: 'PENDING',
        },
        include: userSummaryInclude,
      });
      const token = await this.tokens.issue(user.id, TokenPurpose.INVITATION, tx);
      await this.activity.record(
        { action: ACTIVITY_ACTIONS.USER_CREATED, actorId: actor.id, entityType: 'user', entityId: user.id, entityLabel: `${user.firstName} ${user.lastName}`, metadata: { role: user.role.name }, ipAddress: ctx.ipAddress },
        tx,
      );
      return { user, token };
    });
    await this.sendInvitation(user.email, user.firstName, `${inviter.firstName} ${inviter.lastName}`, token);
    return toUserSummary(user);
  }

  async resendInvitation(actor: AuthUser, id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true, email: true, firstName: true, status: true, passwordHash: true } });
    if (!user) throw AppException.notFound('User');
    if (user.status !== 'PENDING' || user.passwordHash) {
      throw AppException.businessRule('Only pending invitations can be resent');
    }
    const inviter = await this.prisma.user.findUniqueOrThrow({ where: { id: actor.id }, select: { firstName: true, lastName: true } });
    const token = await this.tokens.issue(user.id, TokenPurpose.INVITATION);
    await this.sendInvitation(user.email, user.firstName, `${inviter.firstName} ${inviter.lastName}`, token);
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto, ctx: RequestContext): Promise<UserSummary> {
    const target = await this.loadManageable(actor, id);
    const isSelf = actor.id === id;

    if (dto.roleId && dto.roleId !== target.roleId) {
      if (isSelf) throw AppException.businessRule('You cannot change your own role', 'roleId');
      await this.assertRoleGrantable(actor, dto.roleId);
      if (target.role.key === SYSTEM_ROLES.ADMIN) await this.assertNotLastAdmin(id);
    }
    if (dto.status && dto.status !== target.status) {
      if (isSelf) throw AppException.businessRule('You cannot change your own account status', 'status');
      if (dto.status === 'DEACTIVATED' && target.role.key === SYSTEM_ROLES.ADMIN) await this.assertNotLastAdmin(id);
      if (dto.status === 'ACTIVE' && !target.passwordHash) {
        throw AppException.businessRule('This person has not accepted their invitation yet', 'status');
      }
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        roleId: dto.roleId,
        status: dto.status,
        ...(dto.status === 'ACTIVE' && !target.emailVerifiedAt ? { emailVerifiedAt: new Date() } : {}),
        jobTitle: dto.jobTitle === undefined ? undefined : blankToNull(dto.jobTitle),
        department: dto.department === undefined ? undefined : blankToNull(dto.department),
      },
      include: userSummaryInclude,
    });
    if (dto.status === 'DEACTIVATED' && target.status !== 'DEACTIVATED') await this.sessions.revokeAll(id);

    const action =
      dto.status && dto.status !== target.status
        ? dto.status === 'DEACTIVATED'
          ? ACTIVITY_ACTIONS.USER_DEACTIVATED
          : ACTIVITY_ACTIONS.USER_ACTIVATED
        : ACTIVITY_ACTIONS.USER_UPDATED;
    await this.activity.record({
      action,
      actorId: actor.id,
      entityType: 'user',
      entityId: id,
      entityLabel: `${user.firstName} ${user.lastName}`,
      metadata: dto.roleId && dto.roleId !== target.roleId ? { role: user.role.name } : {},
      ipAddress: ctx.ipAddress,
    });
    return toUserSummary(user);
  }

  setStatus(actor: AuthUser, id: string, active: boolean, ctx: RequestContext): Promise<UserSummary> {
    return this.update(actor, id, { status: active ? 'ACTIVE' : 'DEACTIVATED' }, ctx);
  }

  async remove(actor: AuthUser, id: string, ctx: RequestContext): Promise<void> {
    if (actor.id === id) throw AppException.businessRule('You cannot delete your own account');
    const target = await this.loadManageable(actor, id);
    if (target.role.key === SYSTEM_ROLES.ADMIN) await this.assertNotLastAdmin(id);

    const documents = await this.prisma.document.findMany({ where: { ownerId: id }, select: { storageKey: true } });
    await this.prisma.$transaction(async (tx) => {
      await tx.user.delete({ where: { id } });
      await this.activity.record(
        { action: ACTIVITY_ACTIONS.USER_DELETED, actorId: actor.id, entityType: 'user', entityId: id, entityLabel: `${target.firstName} ${target.lastName}`, metadata: { documentsRemoved: documents.length }, ipAddress: ctx.ipAddress },
        tx,
      );
    });
    // Files are removed only after the database commit succeeds; sequential to bound open handles.
    for (const doc of documents) await this.storage.remove('documents', doc.storageKey);
    await this.storage.remove('avatars', target.avatarKey);
  }

  private searchFilter(search: string): Prisma.UserWhereInput[] {
    const terms: Prisma.UserWhereInput[] = [
      { email: { contains: search, mode: 'insensitive' } },
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
      { department: { contains: search, mode: 'insensitive' } },
    ];
    const [first, ...rest] = search.split(/\s+/);
    if (first && rest.length) {
      terms.push({
        firstName: { contains: first, mode: 'insensitive' },
        lastName: { contains: rest.join(' '), mode: 'insensitive' },
      });
    }
    return terms;
  }

  private async loadManageable(actor: AuthUser, id: string) {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        status: true,
        roleId: true,
        avatarKey: true,
        passwordHash: true,
        emailVerifiedAt: true,
        role: { select: { key: true, permissions: { select: { permission: { select: { key: true } } } } } },
      },
    });
    if (!target) throw AppException.notFound('User');
    if (actor.id !== id) {
      assertCanGrant(actor, target.role.permissions.map((p) => p.permission.key as Permission), 'id');
    }
    return target;
  }

  private async assertRoleGrantable(actor: AuthUser, roleId: string): Promise<void> {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      select: { permissions: { select: { permission: { select: { key: true } } } } },
    });
    if (!role) throw AppException.validation([{ field: 'roleId', message: 'Choose a valid role' }]);
    assertCanGrant(actor, role.permissions.map((p) => p.permission.key));
  }

  private async assertNotLastAdmin(excludingId: string): Promise<void> {
    const others = await this.prisma.user.count({
      where: { id: { not: excludingId }, status: 'ACTIVE', role: { key: SYSTEM_ROLES.ADMIN } },
    });
    if (others === 0) throw AppException.businessRule('The workspace must keep at least one active administrator');
  }

  private sendInvitation(email: string, firstName: string, inviter: string, token: string): Promise<void> {
    return this.mail.send(email, mailTemplates.invitation(firstName, inviter, `${this.config.frontendUrl}/reset-password#token=${token}`));
  }
}
