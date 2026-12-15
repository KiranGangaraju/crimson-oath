import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { clearQueryCache, invalidateQueries, setQueryData, useApiQuery } from '@/hooks/useApiQuery';

describe('useApiQuery', () => {
  it('loads, caches, and refetches only invalidated keys', async () => {
    const docs = vi.fn().mockResolvedValue(['a']);
    const users = vi.fn().mockResolvedValue(['u']);
    const { result } = renderHook(() => ({ docs: useApiQuery('t-docs:list', docs), users: useApiQuery('t-users:list', users) }));
    expect(result.current.docs.isLoading).toBe(true);
    await waitFor(() => expect(result.current.docs.data).toEqual(['a']));
    await waitFor(() => expect(result.current.users.data).toEqual(['u']));

    docs.mockResolvedValue(['a', 'b']);
    act(() => invalidateQueries('t-docs'));
    await waitFor(() => expect(result.current.docs.data).toEqual(['a', 'b']));
    expect(docs).toHaveBeenCalledTimes(2);
    expect(users).toHaveBeenCalledTimes(1);
  });

  it('keeps showing previous data while a new key loads', async () => {
    let resolve: (v: string[]) => void = () => undefined;
    const fetcher = vi.fn().mockResolvedValueOnce(['page1']).mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const { result, rerender } = renderHook(({ page }) => useApiQuery(`t-page:${page}`, fetcher), { initialProps: { page: 1 } });
    await waitFor(() => expect(result.current.data).toEqual(['page1']));
    rerender({ page: 2 });
    expect(result.current.data).toEqual(['page1']);
    expect(result.current.isFetching).toBe(true);
    await act(async () => resolve(['page2']));
    await waitFor(() => expect(result.current.data).toEqual(['page2']));
    expect(result.current.isFetching).toBe(false);
  });

  it('applies setQueryData without refetching', async () => {
    const fetcher = vi.fn().mockResolvedValue({ name: 'old' });
    const { result } = renderHook(() => useApiQuery('t-detail:1', fetcher));
    await waitFor(() => expect(result.current.data).toEqual({ name: 'old' }));
    act(() => setQueryData('t-detail:1', { name: 'new' }));
    expect(result.current.data).toEqual({ name: 'new' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('surfaces errors and recovers on refetch', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce('ok');
    const { result } = renderHook(() => useApiQuery('t-err', fetcher));
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.data).toBe('ok'));
    expect(result.current.error).toBeNull();
  });

  it('does nothing for a null key', () => {
    const fetcher = vi.fn();
    const { result } = renderHook(() => useApiQuery(null, fetcher));
    expect(fetcher).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
  });

  it('clears the cache on session expiry without refetching mounted queries', async () => {
    const fetcher = vi.fn().mockResolvedValue('secret');
    const { result } = renderHook(() => useApiQuery('t-expiry', fetcher));
    await waitFor(() => expect(result.current.data).toBe('secret'));
    act(() => clearQueryCache());
    await new Promise((r) => setTimeout(r, 20));
    expect(fetcher).toHaveBeenCalledTimes(1);
    const second = renderHook(() => useApiQuery('t-expiry', vi.fn(() => new Promise(() => undefined))));
    expect(second.result.current.data).toBeUndefined();
  });
});
