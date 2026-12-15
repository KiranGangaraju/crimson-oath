'use client';

import { X } from 'lucide-react';
import { useState } from 'react';
import { CALENDAR_LIMITS, type UserRef } from '@vellum/shared';
import { useFieldIds } from '@/components/forms/FormField';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useDebounce } from '@/hooks/useDebounce';
import { api } from '@/lib/api/client';

/**
 * Directory search for invitees (active people only), keeping chosen people as chips. Same interaction as the
 * documents PeoplePicker, with invitation wording and the organiser excluded.
 */
export function AttendeePicker({ value, onChange, known, onBlur, excludeId }: { value: string[]; onChange: (ids: string[]) => void; known: UserRef[]; onBlur: () => void; excludeId: string }) {
  const { inputId, describedBy, invalid } = useFieldIds();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<UserRef[]>(known);
  const term = useDebounce(search.trim(), 250);
  const results = useApiQuery(term.length >= 2 ? `directory:${term}` : null, (signal) => api.get<UserRef[]>('/users/directory', { query: { search: term }, signal }));
  const byId = new Map(picked.map((p) => [p.id, p]));
  const options = (results.data ?? []).filter((u) => !value.includes(u.id) && u.id !== excludeId);
  const full = value.length >= CALENDAR_LIMITS.attendeesMax;
  const listId = `${inputId}-options`;
  const open = term.length >= 2 && search.length > 0;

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
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          value={search}
          disabled={full}
          onChange={(e) => setSearch(e.target.value)}
          onBlur={onBlur}
          placeholder={full ? `Up to ${CALENDAR_LIMITS.attendeesMax} people` : 'Invite people by name or email'}
          trailing={results.isFetching ? <Spinner className="size-4" /> : undefined}
        />
        {open && (
          <ul id={listId} role="listbox" aria-label="Matching people" className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 animate-fade-in overflow-auto rounded-md border border-line bg-surface p-1 shadow-pop">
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
        <ul className="stagger flex flex-wrap gap-1.5" aria-label="Invited people">
          {value.map((id) => {
            const user = byId.get(id);
            const name = user?.fullName ?? 'Unknown person';
            return (
              <li key={id} className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-2 py-0.5 pr-1 pl-0.5 text-[13px]">
                <Avatar name={name} src={user?.avatarUrl} size="xs" />
                {name}
                <button type="button" onClick={() => onChange(value.filter((v) => v !== id))} className="rounded-xs p-0.5 text-ink-3 hover:text-ink" aria-label={`Remove ${name} from the invitation`}>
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
