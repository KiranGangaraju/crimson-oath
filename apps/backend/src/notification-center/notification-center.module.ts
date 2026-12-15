import { Global, Module } from '@nestjs/common';
import { NotificationCenterService } from './notification-center.service';

/** Global so any feature module can inject NotificationCenterService without importing this module. */
@Global()
@Module({
  controllers: [],
  providers: [NotificationCenterService],
  exports: [NotificationCenterService],
})
export class NotificationCenterModule {}
