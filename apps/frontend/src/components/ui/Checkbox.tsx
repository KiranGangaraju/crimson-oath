import { Check } from 'lucide-react';
import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  description?: ReactNode;
  invalid?: boolean;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, description, invalid, className, id, ...props },
  ref,
) {
  return (
    <label htmlFor={id} className={cn('group flex cursor-pointer items-start gap-3', props.disabled && 'cursor-not-allowed opacity-60', className)}>
      <span className="relative mt-0.5 flex size-[18px] shrink-0">
        <input
          ref={ref}
          id={id}
          type="checkbox"
          aria-invalid={invalid || undefined}
          className={cn(
            'peer size-[18px] cursor-pointer appearance-none rounded-xs border bg-surface transition-colors checked:border-accent checked:bg-accent',
            invalid ? 'border-danger' : 'border-line-strong group-hover:border-ink-3',
          )}
          {...props}
        />
        <Check aria-hidden strokeWidth={3} className="pointer-events-none absolute inset-0.5 size-3.5 text-accent-ink opacity-0 peer-checked:opacity-100" />
      </span>
      <span className="text-sm leading-5">
        <span className="text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] text-ink-3">{description}</span>}
      </span>
    </label>
  );
});
