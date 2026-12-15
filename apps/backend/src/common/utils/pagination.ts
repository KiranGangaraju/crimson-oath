import type { PaginationMeta } from '@vellum/shared';

export const PAGINATED = Symbol('paginated');

export interface Paginated<T> {
  [PAGINATED]: true;
  items: T[];
  meta: PaginationMeta;
}

export function paginated<T>(items: T[], total: number, page: number, pageSize: number): Paginated<T> {
  return {
    [PAGINATED]: true,
    items,
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

export function isPaginated(value: unknown): value is Paginated<unknown> {
  return typeof value === 'object' && value !== null && PAGINATED in value;
}

export function skipTake(page: number, pageSize: number): { skip: number; take: number } {
  return { skip: (page - 1) * pageSize, take: pageSize };
}
