'use client';

import { X } from 'lucide-react';
import { useState } from 'react';
import type { UserRef } from '@vellum/shared';
import { useFieldIds } from '@/components/forms/FormField';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useDebounce } from '@/hooks/useDebounce';
import { api } from '@/lib/api/client';

/** Searches the workspace directory (active people only) and keeps chosen people as chips. */
export function PeoplePicker({ value, onChange, known, onBlur }: { value: string[]; onChange: (ids: string[]) => void; known: UserRef[]; onBlur: () => void }) {
  const { inputId, describedBy, invalid } = useFieldIds();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<UserRef[]>(known);
  const term = useDebounce(search.trim(), 250);
  const results = useApiQuery(term.length >= 2 ? `directory:${term}` : null, (signal) => api.get<UserRef[]>('/users/directory', { query: { search: term }, signal }));
  const byId = new Map(picked.map((p) => [p.id, p]));
  const options = (results.data ?? []).filter((u) => !value.includes(u.id));
  const listId = `${inputId}-options`;

  const add = (user: UserRef) => {
    setPicked((p) => [...p.filter((x) => x.id !== user.id), user]);
    onChange([...value, user.id]);
    setSearch('');
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          id={inputId}
          aria-describedby={describedBy}
          invalid={invalid}
          role="combobox"
          aria-expanded={options.length > 0 && term.length >= 2}
          aria-controls={listId}
          aria-autocomplete="list"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onBlur={onBlur}
          placeholder="Search people by name or email"
          trailing={results.isFetching ? <Spinner className="size-4" /> : undefined}
        />
        {term.length >= 2 && search && (
          <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-auto rounded-md border border-line bg-surface p-1 shadow-pop">
            {options.length === 0 && !results.isFetching && <li className="px-3 py-2 text-sm text-ink-3">No matching people</li>}
            {options.map((u) => (
              <li key={u.id} role="option" aria-selected={false}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(u)} className="flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left hover:bg-sunken focus-visible:bg-sunken">
                  <Avatar name={u.fullName} src={u.avatarUrl} size="xs" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{u.fullName}</span>
                    <span className="block truncate text-xs text-ink-3">{u.email}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Shared with">
          {value.map((id) => {
            const user = byId.get(id);
            return (
              <li key={id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-0.5 pr-1 pl-0.5 text-[13px]">
                <Avatar name={user?.fullName ?? '?'} src={user?.avatarUrl} size="xs" />
                {user?.fullName ?? 'Unknown person'}
                <button type="button" onClick={() => onChange(value.filter((v) => v !== id))} className="rounded-full p-0.5 text-ink-3 hover:text-ink" aria-label={`Stop sharing with ${user?.fullName ?? 'this person'}`}>
                  <X className="size-3" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
