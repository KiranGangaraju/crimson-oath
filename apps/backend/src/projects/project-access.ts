import type { ProjectRole, ProjectStatus } from '@vellum/shared';

/** What a user may do in one project, resolved from their membership role and the global projects.manage permission. */
export interface ProjectAccess {
  role: ProjectRole | null;
  manage: boolean;
  /** Members and project managers can see the project; everyone else gets a 404. */
  canRead: boolean;
  /** OWNER and EDITOR members (or managers) create, edit, move and comment on tasks. VIEWER is read-only. */
  canWriteTasks: boolean;
  /** OWNER members (or managers) change settings and members, archive and delete. */
  canManage: boolean;
}

export function resolveProjectAccess(role: ProjectRole | null, manage: boolean): ProjectAccess {
  return {
    role,
    manage,
    canRead: manage || role !== null,
    canWriteTasks: manage || role === 'OWNER' || role === 'EDITOR',
    canManage: manage || role === 'OWNER',
  };
}

/** Archived projects are read-only until unarchived. */
export function canEditTasksIn(access: ProjectAccess, status: ProjectStatus): boolean {
  return access.canWriteTasks && status === 'ACTIVE';
}

/** Comment authors may edit their own comments; deletion is also open to project owners and managers. */
export function commentPermissions(access: ProjectAccess, authorId: string, userId: string): { canEdit: boolean; canDelete: boolean } {
  const own = authorId === userId;
  return { canEdit: own, canDelete: own || access.canManage };
}

/** Members a replacement list adds, relative to the current list. */
export function addedMembers(current: readonly string[], next: readonly string[]): string[] {
  const existing = new Set(current);
  return next.filter((id) => !existing.has(id));
}
