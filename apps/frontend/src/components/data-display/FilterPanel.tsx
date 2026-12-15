'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

/**
 * One row of list controls: search on the left, filters and sort on the right.
 * On small screens the filters collapse behind a toggle that shows the active-filter count.
 */
export function FilterPanel({
  search,
  children,
  activeCount,
  onClear,
  stacked = false,
}: {
  search?: ReactNode;
  children: ReactNode;
  activeCount: number;
  onClear: () => void;
  /** Search on its own row, for panels with many filters. */ stacked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-b border-line p-4',
        !stacked && 'lg:flex-row lg:items-center lg:justify-between',
      )}
    >
      <div className={cn('flex items-center gap-2', stacked && '[&>*:first-child]:flex-1')}>
        {search}
        <Button
          variant="secondary"
          className="lg:hidden"
          icon={<SlidersHorizontal className="size-4" />}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          Filters
          {activeCount > 0 && (
            <span className="tabular rounded-full bg-accent px-1.5 text-[11px] text-accent-ink">
              {activeCount}
            </span>
          )}
        </Button>
      </div>
      <div
        className={cn(
          'flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:flex',
          open ? 'flex' : 'hidden',
        )}
      >
        {children}
        {activeCount > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
