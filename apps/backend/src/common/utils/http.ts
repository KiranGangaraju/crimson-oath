import type { Request } from 'express';

export function clientIp(request: Request): string | null {
  const ip = request.ip ?? request.socket.remoteAddress ?? null;
  if (!ip) return null;
  return (ip.startsWith('::ffff:') ? ip.slice(7) : ip).slice(0, 45);
}

/** RFC 6266 / 5987 Content-Disposition with an ASCII fallback and a UTF-8 filename. */
export function contentDisposition(type: 'inline' | 'attachment', filename: string): string {
  const safe = filename.replace(/[\r\n"\\/]/g, '_');
  const ascii = safe.replace(/[^\x20-\x7e]/g, '_');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}
