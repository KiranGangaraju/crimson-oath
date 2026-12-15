'use client';

import { useFormContext } from 'react-hook-form';
import { Alert } from '@/components/feedback/Alert';

/** Form-level (non-field) error, e.g. "Incorrect email or password", set by useFormErrorHandler. */
export function FormError({ title }: { title?: string }) {
  const { formState } = useFormContext();
  const message = formState.errors.root?.server?.message;
  if (!message) return null;
  return (
    <Alert tone="danger" title={title}>
      {message}
    </Alert>
  );
}
