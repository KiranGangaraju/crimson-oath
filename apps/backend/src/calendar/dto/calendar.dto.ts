import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import {
  ACCENT_COLORS,
  CALENDAR_LIMITS,
  EVENT_VISIBILITIES,
  RSVP_RESPONSES,
  type AccentColor,
  type EventPayload,
  type EventReschedulePayload,
  type EventVisibility,
  type RsvpPayload,
  type RsvpResponse,
} from '@vellum/shared';
import { TrimmedText } from '../../common/validators';

const ISO = { strict: true } as const;

export class EventRangeQueryDto {
  @ApiProperty({ format: 'date-time', description: 'Start of the window (inclusive).' })
  @IsISO8601(ISO, { message: 'from must be an ISO 8601 date-time' })
  from!: string;

  @ApiProperty({ format: 'date-time', description: `End of the window (exclusive); at most ${CALENDAR_LIMITS.rangeMaxDays} days after from.` })
  @IsISO8601(ISO, { message: 'to must be an ISO 8601 date-time' })
  to!: string;
}

export class UpcomingQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: CALENDAR_LIMITS.upcomingMax, default: CALENDAR_LIMITS.upcomingDefault })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(CALENDAR_LIMITS.upcomingMax)
  limit: number = CALENDAR_LIMITS.upcomingDefault;
}

export class EventDto implements EventPayload {
  @ApiProperty({ maxLength: CALENDAR_LIMITS.titleMax })
  @TrimmedText(CALENDAR_LIMITS.titleMax)
  @MinLength(1, { message: 'Give the event a title' })
  title!: string;

  @ApiPropertyOptional({ maxLength: CALENDAR_LIMITS.descriptionMax })
  @IsOptional()
  @TrimmedText(CALENDAR_LIMITS.descriptionMax)
  description?: string;

  @ApiPropertyOptional({ maxLength: CALENDAR_LIMITS.locationMax })
  @IsOptional()
  @TrimmedText(CALENDAR_LIMITS.locationMax)
  location?: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601(ISO)
  startsAt!: string;

  @ApiProperty({ format: 'date-time', description: 'Exclusive end. All-day events are normalised to whole UTC days.' })
  @IsISO8601(ISO)
  endsAt!: string;

  @ApiProperty()
  @IsBoolean()
  allDay!: boolean;

  @ApiProperty({ enum: ACCENT_COLORS })
  @IsIn(ACCENT_COLORS)
  color!: AccentColor;

  @ApiProperty({ enum: EVENT_VISIBILITIES })
  @IsIn(EVENT_VISIBILITIES)
  visibility!: EventVisibility;

  @ApiPropertyOptional({ type: [String], format: 'uuid', maxItems: CALENDAR_LIMITS.attendeesMax })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CALENDAR_LIMITS.attendeesMax)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  attendeeIds: string[] = [];

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'A project you are a member of.' })
  @IsOptional()
  @IsUUID('4')
  projectId?: string | null;
}

export class RescheduleEventDto implements EventReschedulePayload {
  @ApiProperty({ format: 'date-time' })
  @IsISO8601(ISO)
  startsAt!: string;

  @ApiProperty({ format: 'date-time' })
  @IsISO8601(ISO)
  endsAt!: string;

  @ApiPropertyOptional({ description: 'Defaults to the current value.' })
  @IsOptional()
  @IsBoolean()
  allDay?: boolean;
}

export class RsvpDto implements RsvpPayload {
  @ApiProperty({ enum: RSVP_RESPONSES })
  @IsIn(RSVP_RESPONSES)
  response!: RsvpResponse;
}
