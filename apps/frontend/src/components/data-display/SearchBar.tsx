'use client';

import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FIELD_LIMITS } from '@vellum/shared';
import { Input } from '@/components/ui/Input';
import { useDebounce } from '@/hooks/useDebounce';

/** Debounced search field: types locally, reports upstream after a pause to avoid a request per keystroke. */
export function SearchBar({ value, onSearch, placeholder = 'Search', label = 'Search' }: { value: string; onSearch: (value: string) => void; placeholder?: string; label?: string }) {
  const [draft, setDraft] = useState(value);
  const debounced = useDebounce(draft, 350);

  // Follow external changes (e.g. "clear filters") by adjusting state during render.
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }

  useEffect(() => {
    if (debounced.trim() !== value) onSearch(debounced.trim());
    // onSearch identity changes every render; only the debounced text should trigger a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [debounced]);

  return (
    <div role="search" className="w-full sm:max-w-xs">
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        maxLength={FIELD_LIMITS.searchMax}
        onChange={(e) => setDraft(e.target.value)}
        leading={<Search className="size-4" />}
        trailing={
          draft ? (
            <button type="button" onClick={() => setDraft('')} aria-label="Clear search" className="flex size-8 items-center justify-center rounded-sm text-ink-3 hover:bg-sunken hover:text-ink">
              <X className="size-4" />
            </button>
          ) : undefined
        }
        className="[&::-webkit-search-cancel-button]:hidden"
      />
    </div>
  );
}
