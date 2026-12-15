import { Global, Module } from '@nestjs/common';
import { NotificationCenterService } from './notification-center.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

/** Global so any feature module can inject NotificationCenterService without importing this module. */
@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationCenterService, NotificationsService],
  exports: [NotificationCenterService],
})
export class NotificationCenterModule {}
