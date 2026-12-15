'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { isAbortError } from '@/lib/api/errors';

/**
 * Minimal query cache: results are cached by key so revisits render instantly, and mutations
 * invalidate by key prefix (only matching queries refetch). Fetches are cancelled when the key
 * changes or the component unmounts.
 */
const cache = new Map<string, unknown>();
const versions = new Map<string, number>();
const mounted = new Map<string, number>();
const listeners = new Set<() => void>();
const MAX_ENTRIES = 100;

const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const matches = (key: string, prefix: string) => prefix === '' || key === prefix || key.startsWith(`${prefix}:`);

/** Drops cached results under the given key prefixes ('' clears everything) and refetches mounted ones. */
export function invalidateQueries(...prefixes: string[]): void {
  for (const key of new Set([...cache.keys(), ...mounted.keys()])) {
    if (prefixes.some((p) => matches(key, p))) {
      cache.delete(key);
      versions.set(key, (versions.get(key) ?? 0) + 1);
    }
  }
  notify();
}

/**
 * Forgets every cached result without refetching (used on sign-out and session expiry, where a refetch
 * would only produce more 401s while the page navigates away).
 */
export function clearQueryCache(): void {
  cache.clear();
}

/** Writes a result directly (e.g. the response of a successful update) without refetching. */
export function setQueryData<T>(key: string, data: T): void {
  cache.set(key, data);
  notify();
}

function store(key: string, data: unknown) {
  if (!cache.has(key) && cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
  cache.set(key, data);
}

export interface QueryResult<T> {
  data: T | undefined;
  error: unknown;
  isLoading: boolean;
  isFetching: boolean;
  refetch: () => void;
}

interface Settled<T> {
  requestId: string | null;
  data: T | undefined;
  error: unknown;
}

export function useApiQuery<T>(key: string | null, fetcher: (signal: AbortSignal) => Promise<T>): QueryResult<T> {
  const version = useSyncExternalStore(subscribe, () => (key ? (versions.get(key) ?? 0) : 0), () => 0);
  const cached = useSyncExternalStore(subscribe, () => (key ? (cache.get(key) as T | undefined) : undefined), () => undefined);
  const [tick, setTick] = useState(0);
  const [settled, setSettled] = useState<Settled<T>>({ requestId: null, data: undefined, error: null });
  const requestId = key ? `${key}#${version}#${tick}` : null;

  useEffect(() => {
    if (!key) return;
    mounted.set(key, (mounted.get(key) ?? 0) + 1);
    return () => {
      const count = (mounted.get(key) ?? 1) - 1;
      if (count > 0) mounted.set(key, count);
      else mounted.delete(key);
    };
  }, [key]);

  useEffect(() => {
    if (!key || !requestId) return;
    const controller = new AbortController();
    fetcher(controller.signal).then(
      (data) => {
        store(key, data);
        setSettled({ requestId, data, error: null });
        notify();
      },
      (error: unknown) => {
        if (!isAbortError(error)) setSettled((prev) => ({ requestId, data: prev.data, error }));
      },
    );
    return () => controller.abort();
    // The fetcher is recreated every render; the request identity is fully described by requestId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId]);

  const refetch = useCallback(() => setTick((t) => t + 1), []);
  const current = settled.requestId === requestId;
  // While a new key loads, keep showing the previous result (e.g. the last table page).
  const data = key ? (cached ?? settled.data) : undefined;
  const error = current ? settled.error : null;
  return {
    data,
    error,
    isLoading: data === undefined && !error && Boolean(key),
    isFetching: Boolean(key) && !current,
    refetch,
  };
}
