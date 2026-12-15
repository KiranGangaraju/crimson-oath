'use client';

import { useCallback } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { errorMessage, isApiError } from '@/lib/api/errors';

/**
 * Maps API errors onto the form: field details become field errors (focused), anything else
 * becomes the form-level `root.server` error rendered by <FormError />.
 */
export function useFormErrorHandler<T extends FieldValues, TOut = T>(form: UseFormReturn<T, unknown, TOut>) {
  return useCallback(
    (error: unknown) => {
      const fields = Object.keys(form.getValues());
      let focused = false;
      let unmapped = false;
      if (isApiError(error) && error.details.length) {
        for (const detail of error.details) {
          const name = detail.field.split('.')[0] ?? detail.field;
          if (fields.includes(name)) {
            form.setError(name as Path<T>, { type: 'server', message: detail.message }, { shouldFocus: !focused });
            focused = true;
          } else unmapped = true;
        }
      }
      if (!focused || unmapped) {
        form.setError('root.server', { type: 'server', message: errorMessage(error) });
      }
    },
    [form],
  );
}
