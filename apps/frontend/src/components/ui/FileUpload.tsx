'use client';

import { FileUp, X } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { formatBytes } from '@vellum/shared';
import { cn } from '@/lib/cn';

export interface FileUploadProps {
  value: File | null;
  onChange: (file: File | null) => void;
  accept?: string;
  hint?: string;
  invalid?: boolean;
  disabled?: boolean;
  id?: string;
  describedBy?: string;
}

/** Drag-and-drop or click-to-browse single-file picker. Validation is left to the form schema. */
export function FileUpload({ value, onChange, accept, hint, invalid, disabled, id, describedBy }: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files[0];
    if (file) onChange(file);
  };

  if (value) {
    return (
      <div className={cn('flex items-center gap-3 rounded-md border bg-surface-2 p-3', invalid ? 'border-danger' : 'border-line')}>
        <span className="flex size-10 items-center justify-center rounded-sm bg-accent-soft text-accent-text">
          <FileUp className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{value.name}</p>
          <p className="tabular text-xs text-ink-3">{formatBytes(value.size)}</p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            onChange(null);
            if (inputRef.current) inputRef.current.value = '';
          }}
          className="flex size-8 items-center justify-center rounded-sm text-ink-3 hover:bg-sunken hover:text-ink"
          aria-label={`Remove ${value.name}`}
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <label
      htmlFor={inputId}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center transition-colors',
        'has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-focus/20',
        dragging ? 'border-accent bg-accent-soft/50' : invalid ? 'border-danger bg-danger-soft/30' : 'border-line-strong bg-surface-2 hover:border-ink-3/60',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-surface text-accent-text shadow-card">
        <FileUp className="size-5" aria-hidden />
      </span>
      <span className="text-sm text-ink">
        <span className="font-medium text-accent-text">Choose a file</span> or drag it here
      </span>
      {hint && <span className="text-xs text-ink-3">{hint}</span>}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="sr-only"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
    </label>
  );
}
