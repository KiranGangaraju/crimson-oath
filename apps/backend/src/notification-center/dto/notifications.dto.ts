import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  MinLength,
  ValidateIf,
  ValidateNested,
  registerDecorator,
} from 'class-validator';
import {
  NOTIFICATION_CLEAR_STATUSES,
  NOTIFICATION_LIMITS,
  NOTIFICATION_STATUSES,
  NOTIFICATION_TYPE_VALUES,
  type NotificationClearStatus,
  type NotificationStatus,
  type NotificationType,
} from '@vellum/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { TrimmedText } from '../../common/validators';
import { isAppRelativeLink } from '../notification.rules';

const emptyToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

/** Rejects absolute and protocol-relative URLs: links must stay inside the app. */
function IsAppRelativeLink(): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isAppRelativeLink',
      target: target.constructor,
      propertyName: String(propertyName),
      validator: {
        validate: (value: unknown) => typeof value === 'string' && isAppRelativeLink(value),
        defaultMessage: () => 'Link must be a path inside the app that starts with "/"',
      },
    });
  };
}

export class NotificationQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: NOTIFICATION_STATUSES, default: 'all' })
  @IsOptional()
  @emptyToUndefined
  @IsIn(NOTIFICATION_STATUSES)
  status: NotificationStatus = 'all';

  @ApiPropertyOptional({ enum: NOTIFICATION_TYPE_VALUES })
  @IsOptional()
  @emptyToUndefined
  @IsIn(NOTIFICATION_TYPE_VALUES)
  type?: NotificationType;
}

/** Bulk delete is explicit: callers must say which notifications to clear, and unread-only is not allowed. */
export class ClearNotificationsQueryDto {
  @ApiProperty({ enum: NOTIFICATION_CLEAR_STATUSES, description: '`read` clears read notifications; `all` clears everything.' })
  @IsIn(NOTIFICATION_CLEAR_STATUSES, { message: 'status must be "read" or "all"' })
  status!: NotificationClearStatus;
}

export class MarkNotificationDto {
  @ApiProperty({ description: 'true marks the notification read, false marks it unread' })
  @IsBoolean()
  read!: boolean;
}

export class NotificationPreferenceDto {
  @ApiProperty({ enum: NOTIFICATION_TYPE_VALUES })
  @IsIn(NOTIFICATION_TYPE_VALUES, { message: 'Unknown notification type' })
  type!: NotificationType;

  @ApiProperty()
  @IsBoolean()
  inApp!: boolean;

  @ApiProperty()
  @IsBoolean()
  email!: boolean;
}

export class UpdatePreferencesDto {
  @ApiProperty({ type: [NotificationPreferenceDto], description: 'Types left out revert to the defaults (in-app on, email off).' })
  @IsArray()
  @ArrayMaxSize(NOTIFICATION_TYPE_VALUES.length)
  @ValidateNested({ each: true })
  @Type(() => NotificationPreferenceDto)
  preferences!: NotificationPreferenceDto[];
}

export class BroadcastDto {
  @ApiProperty({ maxLength: NOTIFICATION_LIMITS.titleMax })
  @TrimmedText(NOTIFICATION_LIMITS.titleMax)
  @MinLength(2)
  title!: string;

  @ApiProperty({ maxLength: NOTIFICATION_LIMITS.bodyMax })
  @TrimmedText(NOTIFICATION_LIMITS.bodyMax)
  @MinLength(1, { message: 'Write a message' })
  body!: string;

  @ApiPropertyOptional({ description: 'App-relative path starting with "/", e.g. /documents. Empty for no link.' })
  @IsOptional()
  @TrimmedText(NOTIFICATION_LIMITS.linkMax)
  @ValidateIf((_, v) => v !== '')
  @IsAppRelativeLink()
  link?: string;
}
