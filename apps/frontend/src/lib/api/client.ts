import { CSRF_HEADER, ENCRYPTION, type PaginatedResponse } from '@vellum/shared';
import { env } from '@/config/env';
import { ApiError } from './errors';
import { __resetChannel, getChannel, isKeyRejected, openResponse, secureFetch } from './secure-channel';

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
}

const SAFE_METHODS = new Set(['GET', 'HEAD']);
const AUTH_PATHS = ['/auth/login', '/auth/refresh', '/auth/csrf', '/auth/logout'];

let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;
let refreshRequest: Promise<boolean> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

/** Registers what happens when the session cannot be refreshed (the auth provider redirects to login). */
export function onSessionExpired(handler: () => void): () => void {
  sessionExpiredHandler = handler;
  return () => {
    if (sessionExpiredHandler === handler) sessionExpiredHandler = null;
  };
}

export function buildUrl(path: string, query?: Query): string {
  const url = new URL(`${env.apiUrl}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function getCsrfToken(force = false): Promise<string> {
  if (csrfToken && !force) return csrfToken;
  csrfRequest ??= secureFetch(buildUrl('/auth/csrf'), { credentials: 'include' })
    .then(async (response) => {
      if (!response.ok) throw await ApiError.fromResponse(response);
      const body = (await response.json()) as { data: { csrfToken: string } };
      csrfToken = body.data.csrfToken;
      return csrfToken;
    })
    .finally(() => {
      csrfRequest = null;
    });
  return csrfRequest;
}

/**
 * Rotates the session once, however many requests hit a 401 at the same moment.
 * Within a tab a shared promise de-duplicates; across tabs the Web Locks API serialises refreshes so
 * two tabs never present the same refresh token concurrently.
 */
export function refreshSession(): Promise<boolean> {
  refreshRequest ??= (async () => {
    const attempt = async () => {
      const response = await secureFetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: { [CSRF_HEADER]: await getCsrfToken() },
      });
      if (response.ok) return true;
      const error = await ApiError.fromResponse(response);
      // Another tab rotated first: our cookies are already fresh.
      return error.code === 'REFRESH_RACE';
    };
    try {
      return typeof navigator !== 'undefined' && navigator.locks
        ? await navigator.locks.request('vellum-session-refresh', attempt)
        : await attempt();
    } catch {
      return false;
    }
  })().finally(() => {
    refreshRequest = null;
  });
  return refreshRequest;
}

async function send(path: string, options: RequestOptions, retried: { auth?: boolean; csrf?: boolean } = {}): Promise<Response> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (!SAFE_METHODS.has(method)) headers[CSRF_HEADER] = await getCsrfToken();

  let response: Response;
  try {
    response = await secureFetch(buildUrl(path, options.query), {
      method,
      headers,
      credentials: 'include',
      signal: options.signal,
      body: options.body === undefined ? undefined : isForm ? (options.body as FormData) : JSON.stringify(options.body),
    });
  } catch {
    if (options.signal?.aborted) throw new ApiError(0, 'ABORTED', 'Request cancelled');
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.', [], undefined);
  }

  if (response.status === 401 && !retried.auth && !AUTH_PATHS.includes(path)) {
    if (await refreshSession()) return send(path, options, { ...retried, auth: true });
    sessionExpiredHandler?.();
  }
  if (response.status === 403 && !retried.csrf && !SAFE_METHODS.has(method)) {
    const error = await ApiError.fromResponse(response.clone());
    if (error.code === 'CSRF_INVALID') {
      await getCsrfToken(true);
      return send(path, options, { ...retried, csrf: true });
    }
  }
  return response;
}

async function parse<T>(response: Response): Promise<T> {
  if (!response.ok) throw await ApiError.fromResponse(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Identical concurrent GETs share one network request; each caller may still cancel independently. */
const inflight = new Map<string, { promise: Promise<unknown>; controller: AbortController; users: number }>();

function dedupedGet<T>(path: string, query: Query | undefined, signal: AbortSignal | undefined): Promise<T> {
  const key = buildUrl(path, query);
  let entry = inflight.get(key);
  // Never join a request whose last caller already cancelled it (e.g. React Strict Mode's mount → unmount → mount).
  if (!entry || entry.controller.signal.aborted) {
    const controller = new AbortController();
    const created: { promise: Promise<unknown>; controller: AbortController; users: number } = {
      controller,
      users: 0,
      promise: send(path, { query, signal: controller.signal })
        .then((r) => parse<unknown>(r))
        .finally(() => {
          if (inflight.get(key) === created) inflight.delete(key);
        }),
    };
    inflight.set(key, created);
    entry = created;
  }
  const shared = entry;
  shared.users++;
  if (!signal) return shared.promise as Promise<T>;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      if (--shared.users === 0) shared.controller.abort();
      reject(new ApiError(0, 'ABORTED', 'Request cancelled'));
    };
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    shared.promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value as T);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

export const api = {
  async get<T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}): Promise<T> {
    return (await dedupedGet<{ data: T }>(path, options.query, options.signal)).data;
  },
  list<T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}): Promise<PaginatedResponse<T>> {
    return dedupedGet<PaginatedResponse<T>>(path, options.query, options.signal);
  },
  async send<T>(path: string, options: RequestOptions & { method: NonNullable<RequestOptions['method']> }): Promise<T> {
    const body = await parse<{ data: T } | undefined>(await send(path, options));
    return body?.data as T;
  },
  post<T>(path: string, body?: unknown) {
    return api.send<T>(path, { method: 'POST', body });
  },
  patch<T>(path: string, body: unknown) {
    return api.send<T>(path, { method: 'PATCH', body });
  },
  put<T>(path: string, body: unknown) {
    return api.send<T>(path, { method: 'PUT', body });
  },
  delete<T = void>(path: string) {
    return api.send<T>(path, { method: 'DELETE' });
  },
};

/**
 * Multipart upload with progress (fetch cannot report upload progress).
 * Shares CSRF and refresh handling with the fetch client and retries once after a refresh.
 */
export function uploadWithProgress<T>(
  path: string,
  form: FormData,
  options: { method?: 'POST' | 'PUT'; onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<T> {
  const method = options.method ?? 'POST';
  const url = buildUrl(path);
  const attempt = async (retried: boolean, rekeyed = false): Promise<T> => {
    const token = await getCsrfToken();
    const channel = await getChannel(rekeyed);
    const result = await new Promise<{ status: number; text: string; encrypted: string | null }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url);
      xhr.withCredentials = true;
      xhr.setRequestHeader(CSRF_HEADER, token);
      xhr.setRequestHeader('Accept', 'application/json');
      // The file itself travels as multipart over TLS; the JSON response is sealed like every other call.
      if (channel) xhr.setRequestHeader(ENCRYPTION.keyHeader, channel.token);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) options.onProgress?.(e.loaded / e.total);
      };
      xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText, encrypted: xhr.getResponseHeader(ENCRYPTION.flagHeader) });
      xhr.onerror = () => reject(new ApiError(0, 'NETWORK', 'The upload failed. Check your connection and try again.'));
      xhr.onabort = () => reject(new ApiError(0, 'ABORTED', 'Upload cancelled'));
      options.signal?.addEventListener('abort', () => xhr.abort(), { once: true });
      xhr.send(form);
    });
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (result.encrypted) headers[ENCRYPTION.flagHeader] = result.encrypted;
    let response = new Response(result.text || null, { status: result.status, headers });
    if (channel) response = await openResponse(response, channel.key, method, new URL(url).pathname);
    if (channel && !rekeyed && (await isKeyRejected(response))) return attempt(retried, true);
    if (result.status === 401 && !retried) {
      if (await refreshSession()) return attempt(true);
      sessionExpiredHandler?.();
    }
    return (await parse<{ data: T }>(response)).data;
  };
  return attempt(false);
}

/** Resolves a backend-relative asset path (e.g. an avatar URL) to an absolute URL. */
export function assetUrl(path: string | null | undefined): string | null {
  return path ? `${env.apiUrl}${path}` : null;
}

/** Ensures the access token is fresh before a full-page navigation to an authenticated API URL. */
export async function ensureFreshSession(): Promise<void> {
  try {
    await api.get('/auth/me');
  } catch {
    /* The 401 path already redirected or refreshed; navigation proceeds either way. */
  }
}

/** Testing hook: clears module state between tests. */
export function __resetClientState(): void {
  csrfToken = null;
  __resetChannel();
  csrfRequest = null;
  refreshRequest = null;
  inflight.clear();
}
