import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { COOKIE_NAMES, CSRF_HEADER, ERROR_CODES } from '@vellum/shared';
import { AppException } from '../../common/app.exception';
import { CsrfService } from '../csrf.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Requires a signed double-submit token on every state-changing request. */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly csrf: CsrfService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    const cookie = (request.cookies as Record<string, string | undefined>)[COOKIE_NAMES.csrf];
    const header = request.header(CSRF_HEADER);
    if (!this.csrf.matches(cookie, header)) {
      throw new AppException(HttpStatus.FORBIDDEN, ERROR_CODES.CSRF_INVALID, 'Security token missing or invalid. Refresh the page and try again.');
    }
    return true;
  }
}
