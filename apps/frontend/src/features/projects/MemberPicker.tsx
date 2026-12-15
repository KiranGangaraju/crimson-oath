'use client';

import { UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { PROJECT_ROLES, PROJECT_ROLE_DESCRIPTIONS, PROJECT_ROLE_LABELS, type ProjectMemberInput, type ProjectRole, type UserRef } from '@vellum/shared';
import { useFieldIds } from '@/components/forms/FormField';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { useApiQuery } from '@/hooks/useApiQuery';
import { useDebounce } from '@/hooks/useDebounce';
import { api } from '@/lib/api/client';

const ROLE_OPTIONS = PROJECT_ROLES.map((r) => ({ value: r, label: PROJECT_ROLE_LABELS[r] }));

/**
 * Directory search plus a member list with a role per person. `locked` people (e.g. the creator) are shown but
 * cannot be removed or re-roled here.
 */
export function MemberPicker({
  value,
  onChange,
  onBlur,
  known,
  locked,
}: {
  value: ProjectMemberInput[];
  onChange: (members: ProjectMemberInput[]) => void;
  onBlur: () => void;
  known: UserRef[];
  locked?: { user: UserRef; role: ProjectRole };
}) {
  const { inputId, describedBy, invalid } = useFieldIds();
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<UserRef[]>(known);
  const term = useDebounce(search.trim(), 250);
  const results = useApiQuery(term.length >= 2 ? `directory:${term}` : null, (signal) => api.get<UserRef[]>('/users/directory', { query: { search: term }, signal }));
  const chosen = new Set([...value.map((m) => m.userId), ...(locked ? [locked.user.id] : [])]);
  const options = (results.data ?? []).filter((u) => !chosen.has(u.id));
  const byId = new Map(people.map((p) => [p.id, p]));
  const listId = `${inputId}-options`;
  const open = term.length >= 2 && search.length > 0;

  const add = (user: UserRef) => {
    setPeople((p) => [...p.filter((x) => x.id !== user.id), user]);
    onChange([...value, { userId: user.id, role: 'EDITOR' }]);
    setSearch('');
  };
  const setRole = (userId: string, role: ProjectRole) => onChange(value.map((m) => (m.userId === userId ? { ...m, role } : m)));
  const remove = (userId: string) => onChange(value.filter((m) => m.userId !== userId));

  const rows = [...(locked ? [{ userId: locked.user.id, role: locked.role, locked: true }] : []), ...value.map((m) => ({ ...m, locked: false }))];

  return (
    <div className="space-y-3">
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
          onChange={(e) => setSearch(e.target.value)}
          onBlur={onBlur}
          placeholder="Add people by name or email"
          leading={<UserPlus className="size-4" />}
          trailing={results.isFetching ? <Spinner className="size-4" /> : undefined}
        />
        {open && (
          <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-20 mt-1 max-h-60 animate-rise overflow-auto rounded-xl border border-line bg-surface-2 p-1 shadow-pop">
            {options.length === 0 && !results.isFetching && <li className="px-3 py-2 text-sm text-ink-3">No matching people</li>}
            {options.map((u) => (
              <li key={u.id} role="option" aria-selected={false}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(u)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent-soft focus-visible:bg-accent-soft">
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
      {rows.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-2" aria-label="Members">
          {rows.map((m) => {
            const user = m.locked && locked ? locked.user : byId.get(m.userId);
            const name = user?.fullName ?? 'Unknown person';
            return (
              <li key={m.userId} className="flex animate-rise items-center gap-3 px-3 py-2">
                <Avatar name={name} src={user?.avatarUrl} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{name}{m.locked && <span className="ml-1.5 text-xs font-normal text-ink-3">(you)</span>}</span>
                  <span className="block truncate text-xs text-ink-3">{PROJECT_ROLE_DESCRIPTIONS[m.role]}</span>
                </span>
                {m.locked ? (
                  <span className="rounded-sm bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">{PROJECT_ROLE_LABELS[m.role]}</span>
                ) : (
                  <>
                    <Select aria-label={`Role for ${name}`} value={m.role} options={ROLE_OPTIONS} onChange={(e) => setRole(m.userId, e.target.value as ProjectRole)} className="h-8 w-28 text-[13px]" />
                    <button type="button" onClick={() => remove(m.userId)} className="rounded-sm p-1.5 text-ink-3 transition-colors hover:bg-danger-soft hover:text-danger" aria-label={`Remove ${name}`}>
                      <X className="size-4" aria-hidden />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
