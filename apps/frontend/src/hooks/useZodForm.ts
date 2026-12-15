'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback } from 'react';
import { useForm, type FieldValues, type UseFormProps, type UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';
import { useFormErrorHandler } from './useFormErrorHandler';

/**
 * React Hook Form + Zod with the app's conventions: validate on blur, re-validate on change,
 * and map API errors back onto fields. `submit` must throw on failure.
 */
export function useZodForm<TIn extends FieldValues, TOut extends FieldValues>(
  schema: z.ZodType<TOut, TIn>,
  options: Omit<UseFormProps<TIn, unknown, TOut>, 'resolver'>,
  submit: (values: TOut, form: UseFormReturn<TIn, unknown, TOut>) => Promise<unknown>,
) {
  const form = useForm<TIn, unknown, TOut>({ mode: 'onTouched', reValidateMode: 'onChange', ...options, resolver: zodResolver(schema) });
  const handleError = useFormErrorHandler(form);
  const { handleSubmit } = form;
  const onSubmit = useCallback(
    (event?: React.BaseSyntheticEvent) =>
      handleSubmit(async (values) => {
        try {
          await submit(values, form);
        } catch (error) {
          handleError(error);
        }
      })(event),
    [handleSubmit, handleError, submit, form],
  );
  return { form, onSubmit };
}
