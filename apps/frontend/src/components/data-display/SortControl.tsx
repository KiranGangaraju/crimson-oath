'use client';

import { ArrowDownWideNarrow, ArrowUpNarrowWide } from 'lucide-react';
import type { SortOrder } from '@vellum/shared';
import { IconButton } from '@/components/ui/IconButton';
import { Select, type SelectOption } from '@/components/ui/Select';

export function SortControl({ options, sortBy, sortOrder, onChange }: { options: SelectOption[]; sortBy: string; sortOrder: SortOrder; onChange: (sortBy: string, sortOrder: SortOrder) => void }) {
  return (
    <div className="flex items-center gap-1">
      <Select aria-label="Sort by" options={options} value={sortBy} onChange={(e) => onChange(e.target.value, sortOrder)} className="h-9 min-w-36 text-[13px]" />
      <IconButton
        label={sortOrder === 'asc' ? 'Ascending — switch to descending' : 'Descending — switch to ascending'}
        icon={sortOrder === 'asc' ? <ArrowUpNarrowWide className="size-4" /> : <ArrowDownWideNarrow className="size-4" />}
        onClick={() => onChange(sortBy, sortOrder === 'asc' ? 'desc' : 'asc')}
        size="sm"
        className="size-9 border border-line-strong"
      />
    </div>
  );
}
