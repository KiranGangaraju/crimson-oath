'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';
import { get, useFormContext, type FieldError } from 'react-hook-form';
import { cn } from '@/lib/cn';

interface FieldIds {
  inputId: string;
  hintId: string;
  errorId: string;
  describedBy: string | undefined;
  invalid: boolean;
}

const FieldContext = createContext<FieldIds | null>(null);

export function useFieldIds(): FieldIds {
  const ctx = useContext(FieldContext);
  if (!ctx) throw new Error('Form controls must be rendered inside <FormField>');
  return ctx;
}

export interface FormFieldProps {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean;
  children: ReactNode;
  className?: string;
  /** Extra element to the right of the label, e.g. a "Forgot password?" link. */
  labelAside?: ReactNode;
}

/** Wires label, hint and error message to its control with ids and aria attributes. */
export function FormField({ name, label, hint, required, hideLabel, children, className, labelAside }: FormFieldProps) {
  const { formState } = useFormContext();
  const error = get(formState.errors, name) as FieldError | undefined;
  const base = useId();
  const ids: FieldIds = {
    inputId: `${base}-input`,
    hintId: `${base}-hint`,
    errorId: `${base}-error`,
    describedBy: [hint ? `${base}-hint` : null, error ? `${base}-error` : null].filter(Boolean).join(' ') || undefined,
    invalid: Boolean(error),
  };

  return (
    <FieldContext.Provider value={ids}>
      <div className={cn('space-y-1.5', className)}>
        <div className={cn('flex items-baseline justify-between gap-2', hideLabel && 'sr-only')}>
          <label htmlFor={ids.inputId} className="text-[13px] font-medium text-ink">
            {label}
            {required && (
              <span className="ml-0.5 text-danger" aria-hidden>
                *
              </span>
            )}
          </label>
          {labelAside}
        </div>
        {children}
        {hint && !error && (
          <p id={ids.hintId} className="text-xs text-ink-3">
            {hint}
          </p>
        )}
        {error?.message && (
          <p id={ids.errorId} className="animate-fade-in text-xs font-medium text-danger" role="alert">
            {error.message}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}
