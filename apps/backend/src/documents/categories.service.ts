import { Injectable } from '@nestjs/common';
import { ACTIVITY_ACTIONS, type Category, type CategoryColor } from '@vellum/shared';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { blankToNull } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import type { CategoryDto } from './dto/documents.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogsService,
  ) {}

  async list(): Promise<Category[]> {
    const rows = await this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      take: 200,
      include: { _count: { select: { documents: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      color: row.color as CategoryColor,
      description: row.description,
      documentCount: row._count.documents,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async create(actor: AuthUser, dto: CategoryDto, ctx: RequestContext): Promise<Category> {
    await this.assertNameAvailable(dto.name);
    const row = await this.prisma.category.create({
      data: { name: dto.name, color: dto.color, description: blankToNull(dto.description) },
    });
    await this.activity.record({ action: ACTIVITY_ACTIONS.CATEGORY_CREATED, actorId: actor.id, entityType: 'category', entityId: row.id, entityLabel: row.name, ipAddress: ctx.ipAddress });
    return { id: row.id, name: row.name, color: row.color as CategoryColor, description: row.description, documentCount: 0, createdAt: row.createdAt.toISOString() };
  }

  async replace(actor: AuthUser, id: string, dto: CategoryDto, ctx: RequestContext): Promise<Category> {
    const existing = await this.prisma.category.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppException.notFound('Category');
    await this.assertNameAvailable(dto.name, id);
    const row = await this.prisma.category.update({
      where: { id },
      data: { name: dto.name, color: dto.color, description: blankToNull(dto.description) },
      include: { _count: { select: { documents: true } } },
    });
    await this.activity.record({ action: ACTIVITY_ACTIONS.CATEGORY_UPDATED, actorId: actor.id, entityType: 'category', entityId: id, entityLabel: row.name, ipAddress: ctx.ipAddress });
    return { id: row.id, name: row.name, color: row.color as CategoryColor, description: row.description, documentCount: row._count.documents, createdAt: row.createdAt.toISOString() };
  }

  async remove(actor: AuthUser, id: string, ctx: RequestContext): Promise<void> {
    const existing = await this.prisma.category.findUnique({ where: { id }, select: { name: true } });
    if (!existing) throw AppException.notFound('Category');
    await this.prisma.category.delete({ where: { id } });
    await this.activity.record({ action: ACTIVITY_ACTIONS.CATEGORY_DELETED, actorId: actor.id, entityType: 'category', entityId: id, entityLabel: existing.name, ipAddress: ctx.ipAddress });
  }

  private async assertNameAvailable(name: string, exceptId?: string): Promise<void> {
    const clash = await this.prisma.category.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw AppException.conflict('A category with this name already exists', 'name');
  }
}
