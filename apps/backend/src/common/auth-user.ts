import type { Permission } from '@vellum/shared';

export interface AuthUser {
  id: string;
  email: string;
  sessionId: string;
  roleKey: string;
  permissions: ReadonlySet<Permission>;
}

export function can(user: AuthUser, permission: Permission): boolean {
  return user.permissions.has(permission);
}

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}
