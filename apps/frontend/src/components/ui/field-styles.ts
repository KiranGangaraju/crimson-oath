import { cn } from '@/lib/cn';

/** Shared look for text-like controls so Input, Select, Textarea and DatePicker stay identical. */
export const fieldClasses = (invalid?: boolean, extra?: string) =>
  cn(
    'w-full rounded-md border bg-surface px-3 text-sm text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] duration-150',
    'focus:outline-none focus:ring-3 disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-3',
    invalid
      ? 'border-danger focus:border-danger focus:ring-danger/15'
      : 'border-line-strong hover:border-ink-3/50 focus:border-focus focus:ring-focus/15',
    extra,
  );
