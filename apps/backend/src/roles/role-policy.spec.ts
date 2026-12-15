import type { Permission } from '@vellum/shared';
import type { AuthUser } from '../common/auth-user';
import { assertCanGrant } from './role-policy';

describe('assertCanGrant', () => {
  const actor: AuthUser = { id: 'a', email: 'a@x.io', sessionId: 's', roleKey: 'custom', permissions: new Set<Permission>(['users.read', 'roles.manage']) };

  it('allows granting a subset of your own permissions', () => {
    expect(() => assertCanGrant(actor, ['users.read'])).not.toThrow();
  });

  it('blocks escalation to permissions you lack', () => {
    expect(() => assertCanGrant(actor, ['users.read', 'users.delete'])).toThrow(/cannot grant/);
  });
});
