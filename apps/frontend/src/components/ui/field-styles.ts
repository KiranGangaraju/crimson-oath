import { cn } from '@/lib/cn';

/** Shared look for text-like controls so Input, Select, Textarea and DatePicker stay identical. */
export const fieldClasses = (invalid?: boolean, extra?: string) =>
  cn(
    'w-full rounded-xl border bg-surface-2 px-3.5 text-sm text-ink placeholder:text-ink-3 transition-[border-color,box-shadow,background-color] duration-200',
    'focus:bg-surface focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-3',
    invalid
      ? 'border-danger focus:border-danger focus:ring-danger/15'
      : 'border-line-strong hover:border-accent/40 focus:border-accent focus:ring-glow',
    extra,
  );
