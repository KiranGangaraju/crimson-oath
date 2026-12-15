import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  BroadcastResult,
  NotificationItem,
  NotificationPreferenceRow,
  NotificationsDeleted,
  NotificationsUpdated,
  UnreadCount,
} from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import type { Paginated } from '../common/utils/pagination';
import {
  BroadcastDto,
  ClearNotificationsQueryDto,
  MarkNotificationDto,
  NotificationQueryDto,
  UpdatePreferencesDto,
} from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

/** Every signed-in person owns an inbox, so only broadcasting needs a permission. */
@ApiTags('Notifications')
@ApiCookieAuth('access-token')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List your notifications, newest first', description: 'Filter by status (unread, read, all) and type.' })
  list(@CurrentUser() user: AuthUser, @Query() query: NotificationQueryDto): Promise<Paginated<NotificationItem>> {
    return this.notifications.list(user, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'How many of your notifications are unread' })
  unreadCount(@CurrentUser() user: AuthUser): Promise<UnreadCount> {
    return this.notifications.unreadCount(user);
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Your delivery preferences: one row per notification type' })
  preferences(@CurrentUser() user: AuthUser): Promise<NotificationPreferenceRow[]> {
    return this.notifications.preferences(user);
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Replace your delivery preferences', description: 'Types left out revert to the defaults.' })
  replacePreferences(@CurrentUser() user: AuthUser, @Body() dto: UpdatePreferencesDto): Promise<NotificationPreferenceRow[]> {
    return this.notifications.replacePreferences(user, dto);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all your notifications read' })
  readAll(@CurrentUser() user: AuthUser): Promise<NotificationsUpdated> {
    return this.notifications.readAll(user);
  }

  @Post('broadcast')
  @RequirePermissions('notifications.broadcast')
  @ApiOperation({ summary: 'Send an announcement to every active member except yourself' })
  broadcast(@CurrentUser() user: AuthUser, @Body() dto: BroadcastDto, @ReqContext() ctx: RequestContext): Promise<BroadcastResult> {
    return this.notifications.broadcast(user, dto, ctx);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Mark one of your notifications read or unread' })
  mark(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: MarkNotificationDto): Promise<NotificationItem> {
    return this.notifications.mark(user, id, dto.read);
  }

  @Delete()
  @ApiOperation({ summary: 'Bulk-delete your notifications', description: 'status=read clears read ones; status=all clears everything.' })
  clear(@CurrentUser() user: AuthUser, @Query() query: ClearNotificationsQueryDto): Promise<NotificationsDeleted> {
    return this.notifications.clear(user, query);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete one of your notifications' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string): Promise<void> {
    return this.notifications.remove(user, id);
  }
}
