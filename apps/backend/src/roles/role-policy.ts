import { AppException } from '../common/app.exception';
import type { AuthUser } from '../common/auth-user';

/** Prevents privilege escalation: you may only grant or manage permissions you hold yourself. */
export function assertCanGrant(actor: AuthUser, permissions: Iterable<string>, field = 'roleId'): void {
  const missing = [...permissions].filter((p) => !(actor.permissions as ReadonlySet<string>).has(p));
  if (missing.length > 0) {
    throw new AppException(403, 'FORBIDDEN', 'You cannot grant permissions you do not have yourself', [
      { field, message: 'This role grants permissions you do not have' },
    ]);
  }
}
