import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { fieldClasses } from './field-styles';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  /** Shows a live character count against maxLength. */
  showCount?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid, showCount, className, maxLength, value, ...props },
  ref,
) {
  const length = typeof value === 'string' ? value.length : 0;
  return (
    <div className="relative">
      <textarea
        ref={ref}
        aria-invalid={invalid || undefined}
        maxLength={maxLength}
        value={value}
        className={fieldClasses(invalid, `min-h-24 resize-y py-2.5 leading-6 ${className ?? ''}`)}
        {...props}
      />
      {showCount && maxLength && (
        <span className="tabular pointer-events-none absolute right-3 bottom-2 text-xs text-ink-3" aria-hidden>
          {length}/{maxLength}
        </span>
      )}
    </div>
  );
});
