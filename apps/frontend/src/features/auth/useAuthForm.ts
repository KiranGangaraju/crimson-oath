'use client';

import type { DefaultValues, FieldValues, UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';
import { useZodForm } from '@/hooks/useZodForm';

/** Forms on the public auth screens: no unsaved-changes guard, values cleared from memory on unmount by RHF. */
export function useAuthForm<TIn extends FieldValues, TOut extends FieldValues>(
  schema: z.ZodType<TOut, TIn>,
  defaultValues: DefaultValues<TIn>,
  submit: (values: TOut, form: UseFormReturn<TIn, unknown, TOut>) => Promise<unknown>,
) {
  return useZodForm(schema, { defaultValues, shouldUnregister: false }, submit);
}

/** Only same-origin relative paths are accepted as post-login destinations (prevents open redirects). */
export function safeNext(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
