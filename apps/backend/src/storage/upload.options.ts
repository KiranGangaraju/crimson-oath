import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';

/** Multer options that stream uploads to private temp storage with hard limits. */
export function uploadOptions(tmpDir: string, maxBytes: number): MulterOptions {
  return {
    storage: diskStorage({
      destination: tmpDir,
      filename: (_req, _file, cb) => cb(null, randomUUID()),
    }),
    // Browsers send UTF-8 filenames without declaring a charset; multer otherwise assumes latin1.
    defParamCharset: 'utf8',
    limits: { fileSize: maxBytes, files: 1, fields: 40, fieldSize: 16 * 1024, parts: 50, headerPairs: 50 },
  };
}
