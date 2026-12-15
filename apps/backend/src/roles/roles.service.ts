import { Injectable } from '@nestjs/common';
import { ACTIVITY_ACTIONS, SYSTEM_ROLES, type Permission, type RoleDetail } from '@vellum/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { blankToNull, slugify } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { assertCanGrant } from './role-policy';
import type { CreateRoleDto, UpdateRoleDto } from './dto/roles.dto';

const roleInclude = {
  permissions: { select: { permission: { select: { key: true } } } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

type RoleRecord = Prisma.RoleGetPayload<{ include: typeof roleInclude }>;

function toRole(role: RoleRecord): RoleDetail {
  return {
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: role.permissions.map((p) => p.permission.key as Permission).sort(),
    userCount: role._count.users,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogsService,
  ) {}

  async list(): Promise<RoleDetail[]> {
    const roles = await this.prisma.role.findMany({
      include: roleInclude,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      take: 200,
    });
    return roles.map(toRole);
  }

  async get(id: string): Promise<RoleDetail> {
    const role = await this.prisma.role.findUnique({ where: { id }, include: roleInclude });
    if (!role) throw AppException.notFound('Role');
    return toRole(role);
  }

  async create(actor: AuthUser, dto: CreateRoleDto, ctx: RequestContext): Promise<RoleDetail> {
    assertCanGrant(actor, dto.permissions, 'permissions');
    await this.assertNameAvailable(dto.name);
    const key = await this.uniqueKey(dto.name);
    const permissionIds = await this.permissionIds(dto.permissions);
    const role = await this.prisma.role.create({
      data: {
        key,
        name: dto.name,
        description: blankToNull(dto.description),
        permissions: { create: permissionIds.map((permissionId) => ({ permissionId })) },
      },
      include: roleInclude,
    });
    await this.activity.record({ action: ACTIVITY_ACTIONS.ROLE_CREATED, actorId: actor.id, entityType: 'role', entityId: role.id, entityLabel: role.name, metadata: { permissions: dto.permissions.length }, ipAddress: ctx.ipAddress });
    return toRole(role);
  }

  async update(actor: AuthUser, id: string, dto: UpdateRoleDto, ctx: RequestContext): Promise<RoleDetail> {
    const existing = await this.loadEditable(actor, id);
    if (existing.isSystem && dto.name && dto.name !== existing.name) {
      throw AppException.businessRule('Built-in roles cannot be renamed', 'name');
    }
    if (dto.name && dto.name.toLowerCase() !== existing.name.toLowerCase()) await this.assertNameAvailable(dto.name, id);
    const role = await this.prisma.role.update({
      where: { id },
      data: { name: dto.name, description: dto.description === undefined ? undefined : blankToNull(dto.description) },
      include: roleInclude,
    });
    await this.activity.record({ action: ACTIVITY_ACTIONS.ROLE_UPDATED, actorId: actor.id, entityType: 'role', entityId: id, entityLabel: role.name, ipAddress: ctx.ipAddress });
    return toRole(role);
  }

  async replacePermissions(actor: AuthUser, id: string, permissions: Permission[], ctx: RequestContext): Promise<RoleDetail> {
    const existing = await this.loadEditable(actor, id);
    if (existing.key === SYSTEM_ROLES.ADMIN) {
      throw AppException.businessRule('The Administrator role always has every permission', 'permissions');
    }
    assertCanGrant(actor, permissions, 'permissions');
    const permissionIds = await this.permissionIds(permissions);
    const role = await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })) });
      return tx.role.update({ where: { id }, data: { updatedAt: new Date() }, include: roleInclude });
    });
    await this.activity.record({ action: ACTIVITY_ACTIONS.ROLE_UPDATED, actorId: actor.id, entityType: 'role', entityId: id, entityLabel: role.name, metadata: { permissions: permissions.length }, ipAddress: ctx.ipAddress });
    return toRole(role);
  }

  async remove(actor: AuthUser, id: string, ctx: RequestContext): Promise<void> {
    const role = await this.loadEditable(actor, id);
    if (role.isSystem) throw AppException.businessRule('Built-in roles cannot be deleted');
    if (role._count.users > 0) {
      throw AppException.businessRule(`Reassign the ${role._count.users} member(s) with this role before deleting it`);
    }
    await this.prisma.role.delete({ where: { id } });
    await this.activity.record({ action: ACTIVITY_ACTIONS.ROLE_DELETED, actorId: actor.id, entityType: 'role', entityId: id, entityLabel: role.name, ipAddress: ctx.ipAddress });
  }

  private async loadEditable(actor: AuthUser, id: string): Promise<RoleRecord> {
    const role = await this.prisma.role.findUnique({ where: { id }, include: roleInclude });
    if (!role) throw AppException.notFound('Role');
    const own = await this.prisma.user.findUniqueOrThrow({ where: { id: actor.id }, select: { roleId: true } });
    if (own.roleId === id) throw AppException.businessRule('You cannot modify the role you are assigned to');
    assertCanGrant(actor, role.permissions.map((p) => p.permission.key), 'permissions');
    return role;
  }

  private async assertNameAvailable(name: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.role.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw AppException.conflict('A role with this name already exists', 'name');
  }

  private async uniqueKey(name: string): Promise<string> {
    const base = slugify(name) || 'role';
    const taken = await this.prisma.role.findMany({ where: { key: { startsWith: base } }, select: { key: true } });
    const keys = new Set(taken.map((r) => r.key));
    if (!keys.has(base)) return base;
    let n = 2;
    while (keys.has(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  private async permissionIds(keys: Permission[]): Promise<string[]> {
    const rows = await this.prisma.permission.findMany({ where: { key: { in: keys } }, select: { id: true } });
    if (rows.length !== keys.length) throw AppException.validation([{ field: 'permissions', message: 'Unknown permission' }]);
    return rows.map((r) => r.id);
  }
}
