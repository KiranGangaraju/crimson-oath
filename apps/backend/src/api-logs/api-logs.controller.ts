import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Put, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { ApiLogPurgeResult, ApiLogSettings, ApiLogStats, ApiRequestLogEntry } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import { contentDisposition } from '../common/utils/http';
import type { Paginated } from '../common/utils/pagination';
import { ActivityQueryDto } from '../activity-logs/dto/activity-query.dto';
import { ApiLogsService } from './api-logs.service';
import { AuditExportService } from './audit-export.service';
import { ApiLogQueryDto, ApiLogSettingsDto, ApiLogStatsQueryDto, PurgeApiLogsQueryDto } from './dto/api-logs.dto';

@ApiTags('API logs')
@ApiCookieAuth('access-token')
@Controller('logs')
export class ApiLogsController {
  constructor(
    private readonly logs: ApiLogsService,
    private readonly auditExport: AuditExportService,
  ) {}

  @Get('requests')
  @RequirePermissions('logs.read')
  @ApiOperation({ summary: 'Search, filter, sort and paginate API request logs', description: 'Entries hold metadata only: never bodies, query values or headers.' })
  list(@Query() query: ApiLogQueryDto): Promise<Paginated<ApiRequestLogEntry>> {
    return this.logs.list(query);
  }

  @Get('requests/stats')
  @RequirePermissions('logs.read')
  @ApiOperation({ summary: 'Traffic, error-rate and latency aggregates for 24h, 7d or 30d' })
  stats(@Query() query: ApiLogStatsQueryDto): Promise<ApiLogStats> {
    return this.logs.stats(query.range);
  }

  @Get('requests/:id')
  @RequirePermissions('logs.read')
  @ApiOperation({ summary: 'Get one API request log entry' })
  get(@Param('id', ParseIdPipe) id: string): Promise<ApiRequestLogEntry> {
    return this.logs.get(id);
  }

  @Delete('requests/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('logs.manage')
  @ApiOperation({ summary: 'Delete one API request log entry' })
  remove(@Param('id', ParseIdPipe) id: string): Promise<void> {
    return this.logs.remove(id);
  }

  @Delete('requests')
  @RequirePermissions('logs.manage')
  @ApiOperation({ summary: 'Purge API request logs older than a cut-off', description: 'The cut-off cannot be in the future. Recorded in the audit trail.' })
  purge(@CurrentUser() user: AuthUser, @Query() query: PurgeApiLogsQueryDto, @ReqContext() ctx: RequestContext): Promise<ApiLogPurgeResult> {
    return this.logs.purge(user, query.before, ctx);
  }

  @Get('settings')
  @RequirePermissions('logs.read')
  @ApiOperation({ summary: 'Get the log retention settings' })
  settings(): Promise<ApiLogSettings> {
    return this.logs.getSettings();
  }

  @Put('settings')
  @RequirePermissions('logs.manage')
  @ApiOperation({ summary: 'Replace the log retention settings (1–365 days)' })
  updateSettings(@CurrentUser() user: AuthUser, @Body() dto: ApiLogSettingsDto, @ReqContext() ctx: RequestContext): Promise<ApiLogSettings> {
    return this.logs.updateSettings(user, { retentionDays: dto.retentionDays }, ctx);
  }

  @Get('audit/export')
  @RequirePermissions('activity.read')
  @ApiProduces('text/csv')
  @ApiOperation({
    summary: 'Export the activity trail as CSV',
    description: 'Same filters as GET /activity (from, to, category, actorId…). At most 10 000 rows; X-Export-Truncated is true when more matched.',
  })
  async exportAudit(@Query() query: ActivityQueryDto, @Res({ passthrough: true }) response: Response): Promise<StreamableFile> {
    const { csv, rows, truncated } = await this.auditExport.exportCsv(query);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Export-Rows', String(rows));
    response.setHeader('X-Export-Truncated', String(truncated));
    const stamp = new Date().toISOString().slice(0, 10);
    return new StreamableFile(Buffer.from(csv, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: contentDisposition('attachment', `audit-trail-${stamp}.csv`),
    });
  }
}
