'use client';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SortOrder } from '@vellum/shared';
import { Skeleton } from '@/components/ui/Skeleton';
import { cn } from '@/lib/cn';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
  /** Hide on narrower screens to keep tables readable. */
  hideBelow?: 'md' | 'lg' | 'xl';
  align?: 'left' | 'right';
}

const HIDE = { md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' };

export interface DataTableProps<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  /** Dims rows while a new page/filter loads over existing data. */
  refreshing?: boolean;
  sort?: { by: string; order: SortOrder };
  onSort?: (by: string, order: SortOrder) => void;
  empty: ReactNode;
  /** Card renderer used below the md breakpoint instead of the table. */
  mobileCard?: (row: T) => ReactNode;
}

export function DataTable<T>({ caption, columns, rows, rowKey, loading, refreshing, sort, onSort, empty, mobileCard }: DataTableProps<T>) {
  if (loading && !rows) {
    return (
      <div className="space-y-4 p-5" role="status" aria-label={`Loading ${caption}`}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-3.5 flex-1" />
            <Skeleton className="hidden h-3.5 w-24 md:block" />
            <Skeleton className="hidden h-3.5 w-20 md:block" />
          </div>
        ))}
      </div>
    );
  }
  if (!rows?.length) return <>{empty}</>;

  const ariaSort = (col: Column<T>) => (sort?.by === col.key ? (sort.order === 'asc' ? 'ascending' : 'descending') : col.sortable ? 'none' : undefined);

  return (
    <div className={cn('transition-opacity', refreshing && 'opacity-60')} aria-busy={refreshing || undefined}>
      {mobileCard && <ul className="divide-y divide-line md:hidden">{rows.map((row) => <li key={rowKey(row)}>{mobileCard(row)}</li>)}</ul>}
      <div className={cn('overflow-x-auto', mobileCard && 'hidden md:block')}>
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={ariaSort(col)}
                  className={cn('h-11 px-4 text-[11px] font-bold tracking-[0.12em] text-ink-3 uppercase first:pl-5 last:pr-5', col.align === 'right' ? 'text-right' : 'text-left', col.hideBelow && HIDE[col.hideBelow])}
                >
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key, sort?.by === col.key && sort.order === 'asc' ? 'desc' : 'asc')}
                      className="-mx-1 inline-flex items-center gap-1 rounded-xs px-1 uppercase hover:text-ink"
                    >
                      {col.header}
                      {sort?.by === col.key ? sort.order === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-40" />}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="group transition-colors hover:bg-accent-soft">
                {columns.map((col) => (
                  <td key={col.key} className={cn('px-4 py-3 align-middle first:pl-5 last:pr-5', col.align === 'right' && 'text-right', col.hideBelow && HIDE[col.hideBelow], col.className)}>
                    {col.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
