import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Permission } from '@vellum/shared';
import { AppException } from '../app.exception';
import type { AuthUser } from '../auth-user';
import { PermissionsGuard } from './permissions.guard';

const context = (user?: Partial<AuthUser>) =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

describe('PermissionsGuard', () => {
  const reflector = new Reflector();
  const guard = new PermissionsGuard(reflector);
  const require = (perms: Permission[] | undefined) => jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(perms);

  it('allows routes without permission metadata', () => {
    require(undefined);
    expect(guard.canActivate(context())).toBe(true);
  });

  it('requires every listed permission', () => {
    require(['users.read', 'users.update']);
    const partial = { permissions: new Set<Permission>(['users.read']) };
    expect(() => guard.canActivate(context(partial))).toThrow(AppException);
    const full = { permissions: new Set<Permission>(['users.read', 'users.update']) };
    expect(guard.canActivate(context(full))).toBe(true);
  });

  it('rejects unauthenticated requests on protected routes', () => {
    require(['users.read']);
    expect(() => guard.canActivate(context(undefined))).toThrow(/Authentication required/);
  });
});
