import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { COOKIE_NAMES, CSRF_HEADER, ERROR_CODES } from '@vellum/shared';
import { AppException } from '../../common/app.exception';
import { SKIP_CSRF_KEY } from '../../common/decorators';
import { CsrfService } from '../csrf.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Requires a signed double-submit token on every state-changing request. */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly csrf: CsrfService,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    if (this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [context.getHandler(), context.getClass()])) return true;
    const cookie = (request.cookies as Record<string, string | undefined>)[COOKIE_NAMES.csrf];
    const header = request.header(CSRF_HEADER);
    if (!this.csrf.matches(cookie, header)) {
      throw new AppException(HttpStatus.FORBIDDEN, ERROR_CODES.CSRF_INVALID, 'Security token missing or invalid. Refresh the page and try again.');
    }
    return true;
  }
}
