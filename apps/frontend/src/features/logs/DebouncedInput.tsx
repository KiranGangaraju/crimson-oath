'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/Input';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/cn';

/**
 * A small numeric filter that reports upstream only after typing pauses, and only when the value is valid.
 * Mirrors SearchBar: external resets are followed by adjusting state during render.
 */
export function DebouncedNumberInput({
  value,
  onCommit,
  label,
  placeholder,
  min,
  max,
  suffix,
  className,
}: {
  value: string;
  onCommit: (value: string) => void;
  label: string;
  placeholder?: string;
  min: number;
  max: number;
  suffix?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  const debounced = useDebounce(draft, 400);
  const valid = (text: string) => text === '' || (/^\d+$/.test(text) && Number(text) >= min && Number(text) <= max);

  useEffect(() => {
    if (debounced !== value && valid(debounced.trim())) onCommit(debounced.trim());
    // Only the debounced text should trigger a commit; onCommit and value change identity every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [debounced]);

  return (
    <Input
      type="text"
      inputMode="numeric"
      aria-label={label}
      placeholder={placeholder}
      value={draft}
      invalid={!valid(draft.trim())}
      onChange={(e) => setDraft(e.target.value)}
      trailing={suffix ? <span className="pr-2 font-mono text-[11px] text-ink-3">{suffix}</span> : undefined}
      className={cn('font-mono tabular', className)}
    />
  );
}
