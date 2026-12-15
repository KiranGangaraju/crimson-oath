import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { API_LOG_LIMITS, ENCRYPTION } from '@vellum/shared';
import type { AuthUser } from '../common/auth-user';
import { clientIp } from '../common/utils/http';
import { AppConfigService } from '../config/app-config.service';
import { ApiRequestLogger, type ApiRequestLogInput } from './api-request-logger.service';
import { requestPath, shouldSkipRequest } from './api-logs.utils';

type LoggedRequest = Request & { requestId?: string; user?: AuthUser };

/** The matched route template (e.g. /api/v1/documents/:id); null when no handler matched. */
export function routeTemplate(request: LoggedRequest): string | null {
  // Express types req.route as any; it is set once the router matched a handler.
  const route = (request as { route?: unknown }).route as { path?: unknown } | undefined;
  const path = route?.path;
  if (typeof path !== 'string' || !path) return null;
  const full = path.startsWith('/api') ? path : `${request.baseUrl ?? ''}${path}`;
  return full.slice(0, API_LOG_LIMITS.routeMax);
}

export function buildLogEntry(request: LoggedRequest, response: Response, path: string, durationMs: number, createdAt: Date): ApiRequestLogInput {
  const header = response.getHeader('X-Request-Id');
  const ua = request.headers['user-agent'];
  return {
    requestId: (request.requestId ?? (typeof header === 'string' ? header : '')).slice(0, 64),
    method: request.method.toUpperCase().slice(0, 8),
    path,
    route: routeTemplate(request),
    status: response.statusCode,
    durationMs: Math.round(durationMs * 100) / 100,
    encrypted: Boolean(request.header(ENCRYPTION.keyHeader)),
    userId: request.user?.id ?? null,
    ipAddress: clientIp(request),
    userAgent: ua ? ua.slice(0, 255) : null,
    createdAt,
  };
}

/** Captures one ApiRequestLog per request when the response finishes. */
@Injectable()
export class ApiRequestLogMiddleware implements NestMiddleware {
  constructor(
    private readonly requestLogger: ApiRequestLogger,
    private readonly config: AppConfigService,
  ) {}

  use(request: LoggedRequest, response: Response, next: NextFunction): void {
    if (!this.config.apiLogsEnabled) return next();
    const path = requestPath(request.originalUrl ?? request.url);
    if (shouldSkipRequest(request.method, path)) return next();

    const createdAt = new Date();
    const started = process.hrtime.bigint();
    response.once('finish', () => {
      try {
        const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
        this.requestLogger.enqueue(buildLogEntry(request, response, path, durationMs, createdAt));
      } catch {
        /* Logging must never affect the response. */
      }
    });
    next();
  }
}
