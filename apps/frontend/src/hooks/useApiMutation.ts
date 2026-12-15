'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/lib/api/errors';
import { useToast } from '@/components/feedback/Toast';
import { invalidateQueries } from './useApiQuery';

interface MutationOptions<TResult> {
  successMessage?: string | ((result: TResult) => string);
  /** Show a toast when the mutation fails. Forms usually render errors inline instead. */
  errorToast?: boolean;
  invalidate?: string[];
  onSuccess?: (result: TResult) => void;
}

/** Runs a write with pending state, duplicate-submission protection, cache invalidation and feedback. */
export function useApiMutation<TArgs extends unknown[], TResult>(
  mutate: (...args: TArgs) => Promise<TResult>,
  options: MutationOptions<TResult> = {},
) {
  const [isPending, setPending] = useState(false);
  const running = useRef(false);
  const toast = useToast();
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const run = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      if (running.current) return undefined;
      running.current = true;
      setPending(true);
      const opts = optionsRef.current;
      try {
        const result = await mutate(...args);
        if (opts.invalidate?.length) invalidateQueries(...opts.invalidate);
        const message = typeof opts.successMessage === 'function' ? opts.successMessage(result) : opts.successMessage;
        if (message) toast.success(message);
        opts.onSuccess?.(result);
        return result;
      } catch (error) {
        if (opts.errorToast !== false) toast.error(errorMessage(error));
        throw error;
      } finally {
        running.current = false;
        setPending(false);
      }
    },
    [mutate, toast],
  );

  return { run, isPending };
}
