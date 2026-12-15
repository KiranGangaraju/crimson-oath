import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { UPLOAD_LIMITS } from '@vellum/shared';
import { AuthModule } from '../auth/auth.module';
import { StorageService } from '../storage/storage.service';
import { uploadOptions } from '../storage/upload.options';
import { AvatarsController, ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [
    AuthModule,
    MulterModule.registerAsync({
      inject: [StorageService],
      useFactory: (storage: StorageService) => uploadOptions(storage.tmpDir, UPLOAD_LIMITS.avatarMaxBytes),
    }),
  ],
  controllers: [ProfilesController, AvatarsController],
  providers: [ProfilesService],
})
export class ProfilesModule {}
