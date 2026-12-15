import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { CalendarEventItem, EventProjectRef } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import { CalendarService } from './calendar.service';
import { EventDto, EventRangeQueryDto, RescheduleEventDto, RsvpDto, UpcomingQueryDto } from './dto/calendar.dto';

@ApiTags('Calendar')
@ApiCookieAuth('access-token')
@Controller('events')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  @RequirePermissions('calendar.read')
  @ApiOperation({
    summary: 'Events overlapping a time window that you can see',
    description: 'The window may span at most 62 days. Includes attendees with their RSVP and your own response.',
  })
  list(@CurrentUser() user: AuthUser, @Query() query: EventRangeQueryDto): Promise<CalendarEventItem[]> {
    return this.calendar.list(user, query);
  }

  @Get('upcoming')
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Your next events (organised or attending)' })
  upcoming(@CurrentUser() user: AuthUser, @Query() query: UpcomingQueryDto): Promise<CalendarEventItem[]> {
    return this.calendar.upcoming(user, query.limit);
  }

  @Get('projects')
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Projects you can link an event to' })
  projects(@CurrentUser() user: AuthUser): Promise<EventProjectRef[]> {
    return this.calendar.projectOptions(user);
  }

  @Get(':id')
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Get an event' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string): Promise<CalendarEventItem> {
    return this.calendar.get(user, id);
  }

  @Post()
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Schedule an event and invite attendees' })
  create(@CurrentUser() user: AuthUser, @Body() dto: EventDto, @ReqContext() ctx: RequestContext): Promise<CalendarEventItem> {
    return this.calendar.create(user, dto, ctx);
  }

  @Put(':id')
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Replace an event (organiser or calendar.manage)', description: 'Changing the time resets every RSVP to pending.' })
  replace(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Body() dto: EventDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<CalendarEventItem> {
    return this.calendar.replace(user, id, dto, ctx);
  }

  @Patch(':id')
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Reschedule an event (drag and drop)', description: 'Changing the time resets every RSVP to pending.' })
  reschedule(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Body() dto: RescheduleEventDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<CalendarEventItem> {
    return this.calendar.reschedule(user, id, dto, ctx);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Cancel an event (organiser or calendar.manage); attendees are notified' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    return this.calendar.remove(user, id, ctx);
  }

  @Put(':id/rsvp')
  @RequirePermissions('calendar.read')
  @ApiOperation({ summary: 'Respond to an invitation (attendees only)' })
  rsvp(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Body() dto: RsvpDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<CalendarEventItem> {
    return this.calendar.rsvp(user, id, dto, ctx);
  }

  @Get(':id/ics')
  @RequirePermissions('calendar.read')
  @ApiProduces('text/calendar')
  @ApiOperation({ summary: 'Download the event as an iCalendar (.ics) file' })
  async ics(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.calendar.ics(user, id);
    response.setHeader('Cache-Control', 'private, no-store');
    return file;
  }
}
