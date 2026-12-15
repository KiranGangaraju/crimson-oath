import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsUUID, Max, Min } from 'class-validator';
import {
  API_LOG_LIMITS,
  API_LOG_METHODS,
  API_LOG_RANGES,
  API_LOG_SORT_FIELDS,
  STATUS_CLASSES,
  type ApiLogMethod,
  type ApiLogRange,
  type ApiLogSortField,
  type StatusClass,
} from '@vellum/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ApiLogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: API_LOG_METHODS })
  @IsOptional()
  @IsIn(API_LOG_METHODS)
  method?: ApiLogMethod;

  @ApiPropertyOptional({ enum: STATUS_CLASSES })
  @IsOptional()
  @IsIn(STATUS_CLASSES)
  statusClass?: StatusClass;

  @ApiPropertyOptional({ minimum: 100, maximum: 599 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(599)
  status?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'ISO-8601 date-time, inclusive' })
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  @ApiPropertyOptional({ description: 'ISO-8601 date-time, inclusive' })
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(API_LOG_LIMITS.minDurationMax)
  minDurationMs?: number;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  encrypted?: 'true' | 'false';

  @ApiPropertyOptional({ enum: API_LOG_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(API_LOG_SORT_FIELDS)
  sortBy: ApiLogSortField = 'createdAt';
}

export class ApiLogStatsQueryDto {
  @ApiPropertyOptional({ enum: API_LOG_RANGES, default: '24h' })
  @IsOptional()
  @IsIn(API_LOG_RANGES)
  range: ApiLogRange = '24h';
}

export class PurgeApiLogsQueryDto {
  @ApiProperty({ description: 'Delete entries created before this ISO-8601 date-time (not in the future)' })
  @IsISO8601({ strict: true })
  before!: string;
}

export class ApiLogSettingsDto {
  @ApiProperty({ minimum: API_LOG_LIMITS.retentionDaysMin, maximum: API_LOG_LIMITS.retentionDaysMax })
  @IsInt()
  @Min(API_LOG_LIMITS.retentionDaysMin)
  @Max(API_LOG_LIMITS.retentionDaysMax)
  retentionDays!: number;
}
