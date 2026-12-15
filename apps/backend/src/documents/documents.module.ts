import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { UPLOAD_LIMITS } from '@vellum/shared';
import { StorageService } from '../storage/storage.service';
import { uploadOptions } from '../storage/upload.options';
import { CategoriesService } from './categories.service';
import { CategoriesController, DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [StorageService],
      useFactory: (storage: StorageService) => uploadOptions(storage.tmpDir, UPLOAD_LIMITS.documentMaxBytes),
    }),
  ],
  controllers: [DocumentsController, CategoriesController],
  providers: [DocumentsService, CategoriesService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
