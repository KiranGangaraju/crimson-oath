import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { COOKIE_NAMES } from '@vellum/shared';
import { AppException } from '../../common/app.exception';
import type { AuthUser } from '../../common/auth-user';
import { IS_PUBLIC_KEY } from '../../common/decorators';
import { SessionsService } from '../sessions.service';

/** Global guard: every route requires a valid access-token cookie unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = (request.cookies as Record<string, string | undefined>)[COOKIE_NAMES.access];
    if (!token) throw AppException.unauthenticated();
    request.user = await this.sessions.authenticate(token);
    return true;
  }
}
