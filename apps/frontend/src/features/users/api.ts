import type { RoleDetail } from '@vellum/shared';
import { api } from '@/lib/api/client';

export const USERS_KEY = 'users';
export const ROLES_KEY = 'roles';
export const fetchRoles = (signal?: AbortSignal) => api.get<RoleDetail[]>('/roles', { signal });
