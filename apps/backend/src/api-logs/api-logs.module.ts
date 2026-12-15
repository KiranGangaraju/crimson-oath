import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ApiLogsController } from './api-logs.controller';
import { ApiLogsService } from './api-logs.service';
import { ApiRequestLogMiddleware } from './api-request-log.middleware';
import { ApiRequestLogger } from './api-request-logger.service';
import { AuditExportService } from './audit-export.service';

/** API request logging (capture, retention, insights) and the audit-trail CSV export. */
@Module({
  controllers: [ApiLogsController],
  providers: [ApiLogsService, ApiRequestLogger, AuditExportService],
  exports: [ApiRequestLogger],
})
export class ApiLogsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(ApiRequestLogMiddleware).forRoutes('*path');
  }
}
