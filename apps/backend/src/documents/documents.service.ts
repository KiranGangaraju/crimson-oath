import { Injectable, type StreamableFile } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  DOCUMENT_FILE_TYPES,
  NOTIFICATION_TYPES,
  fileExtension,
  isFutureDate,
  parseIsoDate,
  type ActivityEntry,
  type CategoryColor,
  type DocumentDetail,
  type DocumentSummary,
  type DocumentVisibility,
  type FieldError,
} from '@vellum/shared';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import { can, type AuthUser, type RequestContext } from '../common/auth-user';
import { paginated, skipTake, type Paginated } from '../common/utils/pagination';
import { blankToNull } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { NotificationCenterService } from '../notification-center/notification-center.service';
import type { ActivityQueryDto } from '../activity-logs/dto/activity-query.dto';
import { StorageService } from '../storage/storage.service';
import { MalwareScannerService } from '../storage/malware-scanner.service';
import { detectFileType } from '../storage/file-signature';
import { streamFile } from '../storage/stream-file';
import { toUserRef, userRefSelect } from '../users/user.mapper';
import type { DocumentQueryDto, UpdateDocumentDto, UploadDocumentDto } from './dto/documents.dto';

const summaryInclude = {
  owner: { select: userRefSelect },
  category: { select: { id: true, name: true, color: true } },
} satisfies Prisma.DocumentInclude;

const detailInclude = {
  ...summaryInclude,
  shares: { select: { user: { select: userRefSelect } }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.DocumentInclude;

type SummaryRecord = Prisma.DocumentGetPayload<{ include: typeof summaryInclude }>;
type DetailRecord = Prisma.DocumentGetPayload<{ include: typeof detailInclude }>;

const KIND_EXTENSIONS = DOCUMENT_FILE_TYPES.reduce<Record<string, string[]>>((acc, t) => {
  (acc[t.kind] ??= []).push(t.extension);
  return acc;
}, {});

const INLINE_KINDS = new Set(['pdf', 'image', 'text']);

const SORT: Record<DocumentQueryDto['sortBy'], (o: Prisma.SortOrder) => Prisma.DocumentOrderByWithRelationInput> = {
  title: (o) => ({ title: o }),
  createdAt: (o) => ({ createdAt: o }),
  updatedAt: (o) => ({ updatedAt: o }),
  size: (o) => ({ size: o }),
};

/** Strips any path and control characters from a client-provided filename; used for display only. */
function displayName(original: string): string {
  const base = original.split(/[\\/]/).pop() ?? '';
  const printable = [...base].filter((ch) => ch.charCodeAt(0) > 31 && ch.charCodeAt(0) !== 127).join('');
  return printable.slice(-255) || 'file';
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly scanner: MalwareScannerService,
    private readonly activity: ActivityLogsService,
    private readonly notifications: NotificationCenterService,
  ) {}

  /** Row-level access rule shared by every read path: never trust an id alone. */
  accessibleWhere(user: AuthUser): Prisma.DocumentWhereInput {
    if (can(user, 'documents.manage')) return {};
    return {
      OR: [
        { ownerId: user.id },
        { visibility: 'WORKSPACE' },
        { visibility: 'SHARED', shares: { some: { userId: user.id } } },
      ],
    };
  }

  async list(user: AuthUser, query: DocumentQueryDto): Promise<Paginated<DocumentSummary>> {
    const and: Prisma.DocumentWhereInput[] = [this.accessibleWhere(user)];
    if (query.scope === 'mine') and.push({ ownerId: user.id });
    if (query.scope === 'shared') and.push({ ownerId: { not: user.id } });
    if (query.categoryId) and.push({ categoryId: query.categoryId === 'none' ? null : query.categoryId });
    if (query.visibility) and.push({ visibility: query.visibility });
    if (query.kind) and.push({ extension: { in: KIND_EXTENSIONS[query.kind] ?? [] } });
    if (query.search) {
      and.push({
        OR: [
          { title: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          { originalName: { contains: query.search, mode: 'insensitive' } },
          { tags: { has: query.search.toLowerCase() } },
        ],
      });
    }
    const where: Prisma.DocumentWhereInput = { AND: and };
    const [total, rows] = await Promise.all([
      this.prisma.document.count({ where }),
      this.prisma.document.findMany({
        where,
        include: summaryInclude,
        orderBy: [SORT[query.sortBy](query.sortOrder), { id: 'asc' }],
        ...skipTake(query.page, query.pageSize),
      }),
    ]);
    return paginated(rows.map((r) => this.toSummary(r, user)), total, query.page, query.pageSize);
  }

  async recent(user: AuthUser, take: number): Promise<DocumentSummary[]> {
    const rows = await this.prisma.document.findMany({
      where: this.accessibleWhere(user),
      include: summaryInclude,
      orderBy: { createdAt: 'desc' },
      take,
    });
    return rows.map((r) => this.toSummary(r, user));
  }

  async get(user: AuthUser, id: string): Promise<DocumentDetail> {
    return this.toDetail(await this.findAccessible(user, id, detailInclude), user);
  }

  async upload(user: AuthUser, file: Express.Multer.File | undefined, dto: UploadDocumentDto, ctx: RequestContext): Promise<DocumentDetail> {
    if (!file) throw AppException.validation([{ field: 'file', message: 'Choose a file to upload' }]);
    try {
      const verified = await this.verifyFile(file);
      const metadata = await this.validateMetadata(dto, user.id);
      const visibility = metadata.visibility ?? 'PRIVATE';
      const recipients = this.resolveRecipients(visibility, metadata.sharedWithIds, []);
      const key = await this.storage.commit('documents', file.path);
      try {
        const document = await this.prisma.document.create({
          data: {
            title: dto.title,
            description: blankToNull(dto.description),
            originalName: displayName(file.originalname),
            storageKey: key,
            extension: verified.extension,
            mimeType: verified.mime,
            size: BigInt(file.size),
            checksum: verified.checksum,
            visibility,
            tags: metadata.tags ?? [],
            reviewDate: metadata.reviewDate ?? null,
            ownerId: user.id,
            categoryId: metadata.categoryId ?? null,
            shares: recipients.length ? { create: recipients.map((userId) => ({ userId })) } : undefined,
          },
          include: detailInclude,
        });
        await this.activity.record({
          action: ACTIVITY_ACTIONS.DOCUMENT_UPLOADED,
          actorId: user.id,
          entityType: 'document',
          entityId: document.id,
          entityLabel: document.title,
          metadata: { size: file.size, type: verified.extension },
          ipAddress: ctx.ipAddress,
        });
        await this.notifyShared(user, document.id, document.title, recipients);
        return this.toDetail(document, user);
      } catch (error) {
        await this.storage.remove('documents', key);
        throw error;
      }
    } finally {
      await this.storage.discardTmp(file.path);
    }
  }

  async update(user: AuthUser, id: string, dto: UpdateDocumentDto, ctx: RequestContext): Promise<DocumentDetail> {
    const existing = await this.findEditable(user, id);
    const metadata = await this.validateMetadata(dto, existing.ownerId);
    const visibility = metadata.visibility ?? (existing.visibility);
    const current = existing.shares.map((s) => s.userId);
    const recipients = this.resolveRecipients(visibility, metadata.sharedWithIds, current);
    const sharesChanged =
      visibility !== existing.visibility ||
      recipients.length !== current.length ||
      recipients.some((id) => !current.includes(id));

    const document = await this.prisma.$transaction(async (tx) => {
      if (sharesChanged) {
        await tx.documentShare.deleteMany({ where: { documentId: id } });
        if (recipients.length) await tx.documentShare.createMany({ data: recipients.map((userId) => ({ documentId: id, userId })) });
      }
      return tx.document.update({
        where: { id },
        data: {
          title: dto.title,
          description: dto.description === undefined ? undefined : blankToNull(dto.description),
          categoryId: metadata.categoryId,
          visibility: metadata.visibility,
          tags: metadata.tags,
          reviewDate: metadata.reviewDate,
        },
        include: detailInclude,
      });
    });
    await this.activity.record({
      action: sharesChanged ? ACTIVITY_ACTIONS.DOCUMENT_SHARED : ACTIVITY_ACTIONS.DOCUMENT_UPDATED,
      actorId: user.id,
      entityType: 'document',
      entityId: id,
      entityLabel: document.title,
      metadata: sharesChanged ? { visibility: document.visibility, recipients: document.shares.length } : {},
      ipAddress: ctx.ipAddress,
    });
    if (sharesChanged) await this.notifyShared(user, id, document.title, recipients.filter((userId) => !current.includes(userId)));
    return this.toDetail(document, user);
  }

  async replaceFile(user: AuthUser, id: string, file: Express.Multer.File | undefined, ctx: RequestContext): Promise<DocumentDetail> {
    if (!file) throw AppException.validation([{ field: 'file', message: 'Choose a file to upload' }]);
    try {
      const existing = await this.findEditable(user, id);
      const verified = await this.verifyFile(file);
      const key = await this.storage.commit('documents', file.path);
      let document: DetailRecord;
      try {
        document = await this.prisma.document.update({
          where: { id },
          data: {
            storageKey: key,
            originalName: displayName(file.originalname),
            extension: verified.extension,
            mimeType: verified.mime,
            size: BigInt(file.size),
            checksum: verified.checksum,
          },
          include: detailInclude,
        });
      } catch (error) {
        await this.storage.remove('documents', key);
        throw error;
      }
      await this.storage.remove('documents', existing.storageKey);
      await this.activity.record({ action: ACTIVITY_ACTIONS.DOCUMENT_REPLACED, actorId: user.id, entityType: 'document', entityId: id, entityLabel: document.title, metadata: { size: file.size, type: verified.extension }, ipAddress: ctx.ipAddress });
      return this.toDetail(document, user);
    } finally {
      await this.storage.discardTmp(file.path);
    }
  }

  async remove(user: AuthUser, id: string, ctx: RequestContext): Promise<void> {
    const existing = await this.findEditable(user, id);
    await this.prisma.document.delete({ where: { id } });
    await this.storage.remove('documents', existing.storageKey);
    await this.activity.record({ action: ACTIVITY_ACTIONS.DOCUMENT_DELETED, actorId: user.id, entityType: 'document', entityId: id, entityLabel: existing.title, ipAddress: ctx.ipAddress });
  }

  async content(user: AuthUser, id: string, disposition: 'inline' | 'attachment', ctx: RequestContext): Promise<StreamableFile> {
    const document = await this.findAccessible(user, id, {});
    const kind = DOCUMENT_FILE_TYPES.find((t) => t.extension === document.extension)?.kind;
    const inline = disposition === 'inline' && kind !== undefined && INLINE_KINDS.has(kind);
    if (!inline) {
      await this.prisma.document.update({ where: { id }, data: { downloadCount: { increment: 1 }, updatedAt: document.updatedAt } });
      await this.activity.record({ action: ACTIVITY_ACTIONS.DOCUMENT_DOWNLOADED, actorId: user.id, entityType: 'document', entityId: id, entityLabel: document.title, ipAddress: ctx.ipAddress });
    }
    return streamFile(this.storage.openRead('documents', document.storageKey), {
      type: kind === 'text' ? `${document.mimeType}; charset=utf-8` : document.mimeType,
      disposition: inline ? 'inline' : 'attachment',
      filename: document.originalName,
      length: Number(document.size),
    });
  }

  async history(user: AuthUser, id: string, query: ActivityQueryDto): Promise<Paginated<ActivityEntry>> {
    await this.findAccessible(user, id, {});
    return this.activity.list({ ...query, entityType: 'document', entityId: id }, {});
  }

  /** Tells people newly added to a document's share list; delivery never fails the document operation. */
  private async notifyShared(actor: AuthUser, documentId: string, title: string, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    await this.notifications.notify(
      userIds.map((userId) => ({
        userId,
        type: NOTIFICATION_TYPES.DOCUMENT_SHARED,
        title: `A document was shared with you: ${title}`,
        link: `/documents/${documentId}`,
        actorId: actor.id,
      })),
    );
  }

  private async findAccessible<I extends Prisma.DocumentInclude>(user: AuthUser, id: string, include: I) {
    const document = await this.prisma.document.findFirst({
      where: { AND: [{ id }, this.accessibleWhere(user)] },
      include,
    });
    // 404 rather than 403 so that ids of documents the user cannot see are not confirmed to exist.
    if (!document) throw AppException.notFound('Document');
    return document;
  }

  private async findEditable(user: AuthUser, id: string) {
    const document = await this.findAccessible(user, id, { shares: { select: { userId: true } } });
    if (document.ownerId !== user.id && !can(user, 'documents.manage')) {
      throw AppException.forbidden('Only the owner can change this document');
    }
    return document;
  }

  private async verifyFile(file: Express.Multer.File): Promise<{ extension: string; mime: string; checksum: string }> {
    const extension = fileExtension(file.originalname);
    const detected = await detectFileType(file.path, file.size, extension);
    if (!detected.ok) throw AppException.fileRejected(detected.reason);
    const scan = await this.scanner.scan(file.path);
    if (!scan.clean) throw AppException.fileRejected(scan.reason);
    return { extension: detected.type.extension, mime: detected.type.mime, checksum: await this.storage.checksum(file.path) };
  }

  /** Final share list: only SHARED documents keep recipients, and they must have at least one. */
  private resolveRecipients(visibility: DocumentVisibility, provided: string[] | undefined, current: string[]): string[] {
    if (visibility !== 'SHARED') return [];
    const recipients = provided ?? current;
    if (recipients.length === 0) {
      throw AppException.validation([{ field: 'sharedWithIds', message: 'Choose at least one person to share with' }]);
    }
    return recipients;
  }

  /** Business-rule validation for metadata fields that were provided; absent fields stay undefined. */
  private async validateMetadata(
    dto: UploadDocumentDto | UpdateDocumentDto,
    ownerId: string,
  ): Promise<{
    categoryId?: string | null;
    visibility?: DocumentVisibility;
    tags?: string[];
    sharedWithIds?: string[];
    reviewDate?: Date | null;
  }> {
    const errors: FieldError[] = [];
    let categoryId: string | null | undefined;
    let reviewDate: Date | null | undefined;
    let tags: string[] | undefined;
    let sharedWithIds: string[] | undefined;

    if (dto.categoryId !== undefined) {
      if (dto.categoryId === '') categoryId = null;
      else if (await this.prisma.category.findUnique({ where: { id: dto.categoryId }, select: { id: true } })) categoryId = dto.categoryId;
      else errors.push({ field: 'categoryId', message: 'Choose a valid category' });
    }

    if (dto.tags !== undefined) {
      tags = dto.tags.map((t) => t.toLowerCase());
      if (new Set(tags).size !== tags.length) errors.push({ field: 'tags', message: 'Tags must be unique' });
    }

    if (dto.reviewDate !== undefined) {
      if (dto.reviewDate === '') reviewDate = null;
      else if (isFutureDate(dto.reviewDate)) reviewDate = parseIsoDate(dto.reviewDate);
      else errors.push({ field: 'reviewDate', message: 'Review date must be in the future' });
    }

    if (dto.sharedWithIds !== undefined) {
      sharedWithIds = dto.sharedWithIds.filter((id) => id !== ownerId);
      if (sharedWithIds.length) {
        const found = await this.prisma.user.count({ where: { id: { in: sharedWithIds }, status: 'ACTIVE' } });
        if (found !== sharedWithIds.length) errors.push({ field: 'sharedWithIds', message: 'Some recipients are not active members' });
      }
    }

    if (errors.length) throw AppException.validation(errors);
    return { categoryId, visibility: dto.visibility, tags, sharedWithIds, reviewDate };
  }

  private toSummary(row: SummaryRecord, user: AuthUser): DocumentSummary {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      originalName: row.originalName,
      extension: row.extension,
      mimeType: row.mimeType,
      size: Number(row.size),
      visibility: row.visibility,
      tags: row.tags,
      reviewDate: row.reviewDate?.toISOString().slice(0, 10) ?? null,
      category: row.category ? { ...row.category, color: row.category.color as CategoryColor } : null,
      owner: toUserRef(row.owner),
      canEdit: row.ownerId === user.id || can(user, 'documents.manage'),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toDetail(row: DetailRecord, user: AuthUser): DocumentDetail {
    return {
      ...this.toSummary(row, user),
      sharedWith: row.shares.map((s) => toUserRef(s.user)),
      downloadCount: row.downloadCount,
      checksum: row.checksum,
    };
  }
}
