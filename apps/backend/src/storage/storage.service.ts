import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { createReadStream, type ReadStream } from 'node:fs';
import { copyFile, mkdir, readdir, rename, stat, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { AppConfigService } from '../config/app-config.service';

export type StorageBucket = 'documents' | 'avatars';

const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TMP_MAX_AGE_MS = 60 * 60 * 1000;

/**
 * Private on-disk object storage. Files are addressed only by server-generated UUID keys,
 * never by user-supplied names, and are stored without extensions or execute permissions.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  readonly tmpDir: string;

  constructor(private readonly config: AppConfigService) {
    this.tmpDir = join(config.storageDir, 'tmp');
  }

  async onModuleInit(): Promise<void> {
    await Promise.all(
      ['tmp', 'documents', 'avatars'].map((dir) => mkdir(join(this.config.storageDir, dir), { recursive: true })),
    );
    await this.sweepTmp();
  }

  newTmpName(): string {
    return randomUUID();
  }

  /** Moves a validated temp upload into the bucket and returns its new key. */
  async commit(bucket: StorageBucket, tmpPath: string): Promise<string> {
    const key = randomUUID();
    const target = this.pathFor(bucket, key);
    await mkdir(join(this.config.storageDir, bucket, key.slice(0, 2)), { recursive: true });
    try {
      await rename(tmpPath, target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
      await copyFile(tmpPath, target);
      await unlink(tmpPath);
    }
    return key;
  }

  openRead(bucket: StorageBucket, key: string): ReadStream {
    return createReadStream(this.pathFor(bucket, key));
  }


  async remove(bucket: StorageBucket, key: string | null | undefined): Promise<void> {
    if (!key) return;
    try {
      await unlink(this.pathFor(bucket, key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn({ message: 'Failed to delete stored file', bucket });
      }
    }
  }

  async discardTmp(path: string | undefined): Promise<void> {
    if (path) await unlink(path).catch(() => undefined);
  }

  /** Streams the file through SHA-256 without buffering it in memory. */
  async checksum(path: string): Promise<string> {
    const hash = createHash('sha256');
    await pipeline(createReadStream(path), hash);
    return hash.digest('hex');
  }


  private pathFor(bucket: StorageBucket, key: string): string {
    if (!KEY_RE.test(key)) throw new Error('Invalid storage key');
    return join(this.config.storageDir, bucket, key.slice(0, 2), key);
  }

  private async sweepTmp(): Promise<void> {
    const now = Date.now();
    for (const name of await readdir(this.tmpDir)) {
      const path = join(this.tmpDir, name);
      const info = await stat(path).catch(() => null);
      if (info && now - info.mtimeMs > TMP_MAX_AGE_MS) await unlink(path).catch(() => undefined);
    }
  }
}
