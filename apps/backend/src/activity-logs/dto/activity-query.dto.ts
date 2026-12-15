import { IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches } from 'class-validator';
import { ACTIVITY_ACTIONS, type ActivityAction } from '@vellum/shared';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class ActivityQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(Object.values(ACTIVITY_ACTIONS))
  action?: ActivityAction;

  /** Action family, e.g. "document" or "auth". */
  @IsOptional()
  @IsIn(['auth', 'profile', 'document', 'category', 'user', 'role', 'project', 'task', 'event', 'logs', 'notification'])
  category?: string;

  @IsOptional()
  @IsUUID()
  actorId?: string;

  @IsOptional()
  @IsIn(['user', 'document', 'role', 'category', 'session', 'project', 'task', 'event', 'log', 'notification'])
  entityType?: string;

  @IsOptional()
  @IsUUID()
  entityId?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY, { message: 'from must be YYYY-MM-DD' })
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY, { message: 'to must be YYYY-MM-DD' })
  @IsDateString()
  to?: string;
}
