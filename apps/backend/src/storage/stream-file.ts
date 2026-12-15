import { StreamableFile } from '@nestjs/common';
import type { ReadStream } from 'node:fs';
import { contentDisposition } from '../common/utils/http';

/** Wraps a read stream so it is piped to the client chunk by chunk and always closed. */
export function streamFile(
  stream: ReadStream,
  options: { type: string; disposition: 'inline' | 'attachment'; filename: string; length?: number },
): StreamableFile {
  const file = new StreamableFile(stream, {
    type: options.type,
    disposition: contentDisposition(options.disposition, options.filename),
    length: options.length,
  });
  file.setErrorHandler((error, response) => {
    stream.destroy();
    if (!response.headersSent) response.statusCode = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 404 : 500;
    response.end();
  });
  return file;
}
