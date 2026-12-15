import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ActivityEntry } from '@vellum/shared';
import { type AuthUser, can } from '../common/auth-user';
import { CurrentUser } from '../common/decorators';
import type { Paginated } from '../common/utils/pagination';
import { ActivityLogsService } from './activity-logs.service';
import { ActivityQueryDto } from './dto/activity-query.dto';

@ApiTags('Activity')
@ApiCookieAuth('access-token')
@Controller('activity')
export class ActivityLogsController {
  constructor(private readonly activity: ActivityLogsService) {}

  @Get()
  @ApiOperation({
    summary: 'List activity history',
    description: 'Users with activity.read see the whole workspace; everyone else sees only their own actions.',
  })
  list(@CurrentUser() user: AuthUser, @Query() query: ActivityQueryDto): Promise<Paginated<ActivityEntry>> {
    return this.activity.list(query, can(user, 'activity.read') ? {} : { actorId: user.id });
  }
}
