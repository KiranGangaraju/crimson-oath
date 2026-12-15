import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { access, constants } from 'node:fs/promises';
import type { HealthStatus } from '@vellum/shared';
import { Public } from '../common/decorators';
import { PrismaService } from '../database/prisma.service';
import { AppConfigService } from '../config/app-config.service';

@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe: the process is running' })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get()
  @ApiOperation({ summary: 'Readiness probe: database and storage are reachable' })
  async ready(@Res({ passthrough: true }) response: Response): Promise<HealthStatus> {
    const [database, storage] = await Promise.all([
      this.prisma.isHealthy(),
      access(this.config.storageDir, constants.W_OK).then(() => true, () => false),
    ]);
    const healthy = database && storage;
    if (!healthy) response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: healthy ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      checks: { database: database ? 'up' : 'down', storage: storage ? 'up' : 'down' },
    };
  }
}
