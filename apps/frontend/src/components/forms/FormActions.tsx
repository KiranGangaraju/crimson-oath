'use client';

import type { ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import { Button, type ButtonProps } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export function FormActions({ children, className, align = 'end' }: { children: ReactNode; className?: string; align?: 'start' | 'end' | 'stretch' }) {
  return (
    <div className={cn('flex flex-col-reverse gap-2 pt-2 sm:flex-row', align === 'end' && 'sm:justify-end', align === 'stretch' && '[&>*]:flex-1', className)}>
      {children}
    </div>
  );
}

/** Submit button tied to form state: shows progress and blocks duplicate submissions. */
export function FormSubmitButton({ children, requireDirty, ...props }: ButtonProps & { requireDirty?: boolean }) {
  const { formState } = useFormContext();
  return (
    <Button type="submit" loading={formState.isSubmitting} disabled={(requireDirty && !formState.isDirty) || props.disabled} {...props}>
      {children}
    </Button>
  );
}

/** Restores the form to its last saved values. */
export function FormResetButton({ children = 'Discard changes' }: { children?: ReactNode }) {
  const { formState, reset } = useFormContext();
  return (
    <Button variant="ghost" onClick={() => reset()} disabled={!formState.isDirty || formState.isSubmitting}>
      {children}
    </Button>
  );
}
