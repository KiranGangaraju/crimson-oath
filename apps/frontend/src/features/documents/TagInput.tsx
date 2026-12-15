'use client';

import { X } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { FIELD_LIMITS } from '@vellum/shared';
import { useFieldIds } from '@/components/forms/FormField';
import { fieldClasses } from '@/components/ui/field-styles';

/** Free-text tags: Enter or comma adds, Backspace on empty removes the last. */
export function TagInput({ value, onChange, onBlur }: { value: string[]; onChange: (tags: string[]) => void; onBlur: () => void }) {
  const { inputId, describedBy, invalid } = useFieldIds();
  const [draft, setDraft] = useState('');

  const commit = () => {
    const tag = draft.trim().replace(/\s+/g, ' ');
    if (tag && !value.some((t) => t.toLowerCase() === tag.toLowerCase()) && value.length < FIELD_LIMITS.tagsMax) onChange([...value, tag]);
    setDraft('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
  };

  return (
    <div className={fieldClasses(invalid, 'flex min-h-10 flex-wrap items-center gap-1.5 px-2 py-1.5 focus-within:ring-2 focus-within:ring-focus')}>
      {value.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-sm bg-sunken py-0.5 pr-1 pl-2 text-[13px]">
          {tag}
          <button type="button" onClick={() => onChange(value.filter((t) => t !== tag))} className="rounded-sm p-0.5 text-ink-3 hover:text-ink" aria-label={`Remove tag ${tag}`}>
            <X className="size-3" aria-hidden />
          </button>
        </span>
      ))}
      <input
        id={inputId}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        value={draft}
        maxLength={FIELD_LIMITS.tagMax}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          commit();
          onBlur();
        }}
        placeholder={value.length ? '' : 'Type a tag and press Enter'}
        className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-ink-3"
      />
    </div>
  );
}
