import { forwardRef, type InputHTMLAttributes } from 'react';
import { fieldClasses } from './field-styles';

export interface DatePickerProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
}

/**
 * Native date input (YYYY-MM-DD). The browser supplies a localised, keyboard- and screen-reader-
 * friendly calendar, which beats a bespoke widget on accessibility and bundle size.
 */
export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(function DatePicker({ invalid, className, ...props }, ref) {
  return <input ref={ref} type="date" aria-invalid={invalid || undefined} className={fieldClasses(invalid, `tabular h-10 ${className ?? ''}`)} {...props} />;
});
