import { Injectable } from '@nestjs/common';
import {
  ACTIVITY_ACTIONS,
  AVATAR_FILE_TYPES,
  MIN_AGE_YEARS,
  ageInYears,
  fileExtension,
  isValidTimezone,
  parseIsoDate,
  type CurrentUser,
  type FieldError,
} from '@vellum/shared';
import type { StreamableFile } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { AppException } from '../common/app.exception';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { blankToNull } from '../common/utils/strings';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthService } from '../auth/auth.service';
import { StorageService } from '../storage/storage.service';
import { MalwareScannerService } from '../storage/malware-scanner.service';
import { detectFileType } from '../storage/file-signature';
import { streamFile } from '../storage/stream-file';
import type { UpdateProfileDto } from './dto/profile.dto';

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly storage: StorageService,
    private readonly scanner: MalwareScannerService,
    private readonly activity: ActivityLogsService,
  ) {}

  get(user: AuthUser): Promise<CurrentUser> {
    return this.auth.currentUser(user.id);
  }

  async update(user: AuthUser, dto: UpdateProfileDto, ctx: RequestContext): Promise<CurrentUser> {
    const errors: FieldError[] = [];
    let dateOfBirth: Date | null | undefined;
    if (dto.dateOfBirth !== undefined) {
      if (dto.dateOfBirth === '') dateOfBirth = null;
      else {
        const dob = parseIsoDate(dto.dateOfBirth);
        if (!dob) errors.push({ field: 'dateOfBirth', message: 'Enter a valid date' });
        else if (dob.getTime() > Date.now()) errors.push({ field: 'dateOfBirth', message: 'Date of birth cannot be in the future' });
        else if (ageInYears(dob) < MIN_AGE_YEARS) errors.push({ field: 'dateOfBirth', message: `You must be at least ${MIN_AGE_YEARS} years old` });
        else if (ageInYears(dob) > 120) errors.push({ field: 'dateOfBirth', message: 'Enter a realistic date of birth' });
        else dateOfBirth = dob;
      }
    }
    if (dto.timezone && !isValidTimezone(dto.timezone)) errors.push({ field: 'timezone', message: 'Choose a valid time zone' });
    if (errors.length) throw AppException.validation(errors);

    const optional = (v: string | undefined) => (v === undefined ? undefined : blankToNull(v));
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        jobTitle: optional(dto.jobTitle),
        department: optional(dto.department),
        phone: optional(dto.phone),
        bio: optional(dto.bio),
        timezone: optional(dto.timezone),
        dateOfBirth,
      },
    });
    const changed = Object.keys(dto).filter((k) => dto[k as keyof UpdateProfileDto] !== undefined);
    await this.activity.record({ action: ACTIVITY_ACTIONS.PROFILE_UPDATED, actorId: user.id, entityType: 'user', entityId: user.id, metadata: { fields: changed.join(',') }, ipAddress: ctx.ipAddress });
    return this.auth.currentUser(user.id);
  }

  async replaceAvatar(user: AuthUser, file: Express.Multer.File | undefined, ctx: RequestContext): Promise<CurrentUser> {
    if (!file) throw AppException.validation([{ field: 'file', message: 'Choose an image to upload' }]);
    try {
      const detected = await detectFileType(file.path, file.size, fileExtension(file.originalname), AVATAR_FILE_TYPES);
      if (!detected.ok) throw AppException.fileRejected(detected.reason === 'This file type is not supported' ? 'Use a PNG, JPEG or WebP image' : detected.reason);
      const scan = await this.scanner.scan(file.path);
      if (!scan.clean) throw AppException.fileRejected(scan.reason);

      const previous = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarKey: true } });
      const key = await this.storage.commit('avatars', file.path);
      await this.prisma.user.update({ where: { id: user.id }, data: { avatarKey: key, avatarMime: detected.type.mime } });
      await this.storage.remove('avatars', previous.avatarKey);
      await this.activity.record({ action: ACTIVITY_ACTIONS.PROFILE_AVATAR_UPDATED, actorId: user.id, entityType: 'user', entityId: user.id, ipAddress: ctx.ipAddress });
      return this.auth.currentUser(user.id);
    } finally {
      await this.storage.discardTmp(file.path);
    }
  }

  async removeAvatar(user: AuthUser, ctx: RequestContext): Promise<CurrentUser> {
    const previous = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarKey: true } });
    if (previous.avatarKey) {
      await this.prisma.user.update({ where: { id: user.id }, data: { avatarKey: null, avatarMime: null } });
      await this.storage.remove('avatars', previous.avatarKey);
      await this.activity.record({ action: ACTIVITY_ACTIONS.PROFILE_AVATAR_REMOVED, actorId: user.id, entityType: 'user', entityId: user.id, ipAddress: ctx.ipAddress });
    }
    return this.auth.currentUser(user.id);
  }

  async avatar(userId: string): Promise<StreamableFile> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true, avatarMime: true } });
    if (!user?.avatarKey || !user.avatarMime) throw AppException.notFound('Avatar');
    return streamFile(this.storage.openRead('avatars', user.avatarKey), {
      type: user.avatarMime,
      disposition: 'inline',
      filename: 'avatar',
    });
  }
}
