'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

/** Reads and writes list state (filters, sort, page) in the URL so views are shareable and survive reloads. */
export function useQueryState<K extends string>(defaults: Record<K, string>) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const values = Object.fromEntries(
    (Object.keys(defaults) as K[]).map((key) => [key, params.get(key) ?? defaults[key]]),
  ) as Record<K, string>;

  const update = useCallback(
    (changes: Partial<Record<K, string>>, resetPage = true) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes) as [K, string | undefined][]) {
        if (!value || value === defaults[key]) next.delete(key);
        else next.set(key, value);
      }
      if (resetPage && !('page' in changes)) next.delete('page');
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults is a module-level constant at every call site
    [params, pathname, router],
  );

  return [values, update] as const;
}
