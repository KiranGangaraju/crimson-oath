import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { Permission } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../auth-user';
import { clientIp } from '../utils/http';

export const IS_PUBLIC_KEY = 'isPublic';
/** Skips authentication for the route. CSRF and rate limits still apply. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const PERMISSIONS_KEY = 'permissions';
/** Requires the authenticated user to hold every listed permission. */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
  if (!request.user) throw new Error('CurrentUser used on a public route');
  return request.user;
});

export const ReqContext = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestContext => {
  const request = ctx.switchToHttp().getRequest<Request>();
  const ua = request.headers['user-agent'];
  return { ipAddress: clientIp(request), userAgent: ua ? ua.slice(0, 255) : null };
});

export const SKIP_CSRF_KEY = 'skipCsrf';
/** Exempts a stateless, side-effect-free POST from CSRF (e.g. the encryption handshake). */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
