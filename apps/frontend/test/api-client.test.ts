import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetClientState, api, onSessionExpired } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const errorBody = (statusCode: number, code: string, message = 'x', details: unknown[] = []) => ({ error: { statusCode, code, message, details } });

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;
let routes: Record<string, Handler>;
const calls: { url: string; init: RequestInit }[] = [];

beforeEach(() => {
  __resetClientState();
  calls.length = 0;
  routes = { '/auth/csrf': () => json(200, { data: { csrfToken: 'tok-1' } }) };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      calls.push({ url: input, init });
      const path = new URL(input).pathname.replace('/api/v1', '');
      const handler = routes[`${init.method ?? 'GET'} ${path}`] ?? routes[path];
      if (!handler) throw new Error(`Unexpected request ${init.method ?? 'GET'} ${path}`);
      return handler(input, init);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const count = (path: string) => calls.filter((c) => c.url.includes(path)).length;

describe('api client', () => {
  it('unwraps the data envelope and sends credentials', async () => {
    routes['/auth/me'] = () => json(200, { data: { id: 'u1' } });
    await expect(api.get('/auth/me')).resolves.toEqual({ id: 'u1' });
    expect(calls[0]?.init.credentials).toBe('include');
  });

  it('attaches the CSRF token to unsafe methods only', async () => {
    routes['POST /things'] = () => json(201, { data: { ok: true } });
    routes['GET /things'] = () => json(200, { data: [] });
    await api.post('/things', { a: 1 });
    await api.get('/things');
    const post = calls.find((c) => c.init.method === 'POST' && c.url.endsWith('/things'));
    const get = calls.find((c) => c.init.method === 'GET' && c.url.endsWith('/things'));
    expect((post?.init.headers as Record<string, string>)['x-csrf-token']).toBe('tok-1');
    expect((get?.init.headers as Record<string, string>)['x-csrf-token']).toBeUndefined();
  });

  it('maps error envelopes to ApiError with field details', async () => {
    routes['POST /auth/register'] = () => json(400, errorBody(400, 'VALIDATION_FAILED', 'Check the fields', [{ field: 'email', message: 'Taken' }]));
    const error = await api.post('/auth/register', {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED', details: [{ field: 'email', message: 'Taken' }] });
  });

  it('refreshes once for concurrent 401s, then retries each request', async () => {
    let authed = false;
    routes['/documents'] = () => (authed ? json(200, { data: [], meta: {} }) : json(401, errorBody(401, 'TOKEN_EXPIRED')));
    routes['/dashboard/summary'] = () => (authed ? json(200, { data: { ok: 1 } }) : json(401, errorBody(401, 'TOKEN_EXPIRED')));
    routes['POST /auth/refresh'] = async () => {
      await new Promise((r) => setTimeout(r, 10));
      authed = true;
      return json(200, { data: { refreshed: true } });
    };
    await Promise.all([api.list('/documents'), api.get('/dashboard/summary')]);
    expect(count('/auth/refresh')).toBe(1);
    expect(count('/documents')).toBe(2);
  });

  it('reports an expired session when refresh fails', async () => {
    const expired = vi.fn();
    const off = onSessionExpired(expired);
    routes['/auth/me'] = () => json(401, errorBody(401, 'UNAUTHENTICATED'));
    routes['POST /auth/refresh'] = () => json(401, errorBody(401, 'UNAUTHENTICATED'));
    await expect(api.get('/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledOnce();
    off();
  });

  it('treats a refresh race as success (another tab already rotated)', async () => {
    let n = 0;
    routes['/auth/me'] = () => (n++ === 0 ? json(401, errorBody(401, 'TOKEN_EXPIRED')) : json(200, { data: { id: 'u1' } }));
    routes['POST /auth/refresh'] = () => json(409, errorBody(409, 'REFRESH_RACE'));
    await expect(api.get('/auth/me')).resolves.toEqual({ id: 'u1' });
  });

  it('fetches a new CSRF token and retries once when it is rejected', async () => {
    let n = 0;
    routes['/auth/csrf'] = () => json(200, { data: { csrfToken: `tok-${++n}` } });
    routes['POST /things'] = (_u, init) =>
      (init.headers as Record<string, string>)['x-csrf-token'] === 'tok-2' ? json(200, { data: 'ok' }) : json(403, errorBody(403, 'CSRF_INVALID'));
    await expect(api.post('/things')).resolves.toBe('ok');
    expect(count('/auth/csrf')).toBe(2);
  });

  it('shares one request between identical concurrent GETs', async () => {
    routes['/categories'] = () => json(200, { data: [1] });
    const [a, b] = await Promise.all([api.get('/categories'), api.get('/categories')]);
    expect(a).toEqual([1]);
    expect(b).toEqual([1]);
    expect(count('/categories')).toBe(1);
  });

  it('turns network failures into a friendly error', async () => {
    routes['/auth/me'] = () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(api.get('/auth/me')).rejects.toMatchObject({ code: 'NETWORK', status: 0 });
  });

  it('drops empty query parameters', async () => {
    routes['/documents'] = () => json(200, { data: [], meta: {} });
    await api.list('/documents', { query: { search: '', page: 2, categoryId: undefined } });
    expect(calls.at(-1)?.url).toBe('http://localhost:3001/api/v1/documents?page=2');
  });

  it('does not hand a cancelled shared request to the next caller (Strict Mode remount)', async () => {
    routes['/auth/me'] = async () => {
      await new Promise((r) => setTimeout(r, 5));
      return json(200, { data: { id: 'u1' } });
    };
    const first = new AbortController();
    const cancelled = api.get('/auth/me', { signal: first.signal });
    first.abort();
    await expect(cancelled).rejects.toMatchObject({ code: 'ABORTED' });
    await expect(api.get('/auth/me', { signal: new AbortController().signal })).resolves.toEqual({ id: 'u1' });
  });
});
