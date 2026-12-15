import { addedMembers, canEditTasksIn, commentPermissions, resolveProjectAccess } from './project-access';

describe('project access resolution', () => {
  it('hides projects from non-members without projects.manage', () => {
    expect(resolveProjectAccess(null, false)).toMatchObject({ canRead: false, canWriteTasks: false, canManage: false });
  });

  it('grants roles their documented abilities', () => {
    expect(resolveProjectAccess('OWNER', false)).toMatchObject({ canRead: true, canWriteTasks: true, canManage: true });
    expect(resolveProjectAccess('EDITOR', false)).toMatchObject({ canRead: true, canWriteTasks: true, canManage: false });
    expect(resolveProjectAccess('VIEWER', false)).toMatchObject({ canRead: true, canWriteTasks: false, canManage: false });
  });

  it('lets projects.manage do everything regardless of membership', () => {
    expect(resolveProjectAccess(null, true)).toMatchObject({ canRead: true, canWriteTasks: true, canManage: true });
    expect(resolveProjectAccess('VIEWER', true)).toMatchObject({ canWriteTasks: true, canManage: true });
  });

  it('makes archived projects read-only for tasks', () => {
    const owner = resolveProjectAccess('OWNER', false);
    expect(canEditTasksIn(owner, 'ACTIVE')).toBe(true);
    expect(canEditTasksIn(owner, 'ARCHIVED')).toBe(false);
    expect(canEditTasksIn(resolveProjectAccess('VIEWER', false), 'ACTIVE')).toBe(false);
  });

  it('restricts comment edits to the author and deletes to the author, owners and managers', () => {
    const editor = resolveProjectAccess('EDITOR', false);
    expect(commentPermissions(editor, 'me', 'me')).toEqual({ canEdit: true, canDelete: true });
    expect(commentPermissions(editor, 'someone', 'me')).toEqual({ canEdit: false, canDelete: false });
    expect(commentPermissions(resolveProjectAccess('OWNER', false), 'someone', 'me')).toEqual({ canEdit: false, canDelete: true });
    expect(commentPermissions(resolveProjectAccess(null, true), 'someone', 'me')).toEqual({ canEdit: false, canDelete: true });
  });

  it('finds people added by a member list replacement', () => {
    expect(addedMembers(['a', 'b'], ['b', 'c', 'd'])).toEqual(['c', 'd']);
    expect(addedMembers(['a'], [])).toEqual([]);
  });
});
