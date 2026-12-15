'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { CurrentUser, Permission } from '@vellum/shared';
import { LoadingState } from '@/components/data-display/LoadingState';
import { ErrorState } from '@/components/data-display/ErrorState';
import { api, onSessionExpired } from '@/lib/api/client';
import { isApiError } from '@/lib/api/errors';
import { clearQueryCache, setQueryData, useApiQuery } from '@/hooks/useApiQuery';

interface AuthContextValue {
  user: CurrentUser;
  can: (permission: Permission) => boolean;
  setUser: (user: CurrentUser) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
export const ME_KEY = 'auth:me';

/** Loads the signed-in user once and exposes permissions for UI gating (the API enforces them regardless). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useApiQuery(ME_KEY, (signal) => api.get<CurrentUser>('/auth/me', { signal }));

  // Several requests can fail at once when a session ends; redirect once and do not refetch anything.
  const redirecting = useRef(false);
  const toLogin = useCallback(() => {
    if (redirecting.current) return;
    redirecting.current = true;
    clearQueryCache();
    router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [router, pathname]);

  useEffect(() => onSessionExpired(toLogin), [toLogin]);
  useEffect(() => {
    if (isApiError(me.error) && me.error.status === 401) toLogin();
  }, [me.error, toLogin]);

  const user = me.data;
  const value = useMemo<AuthContextValue | null>(() => {
    if (!user) return null;
    const permissions = new Set(user.permissions);
    return {
      user,
      can: (permission) => permissions.has(permission),
      setUser: (next) => setQueryData(ME_KEY, next),
      logout: async () => {
        try {
          await api.post('/auth/logout');
        } finally {
          redirecting.current = true;
          clearQueryCache();
          router.replace('/login');
        }
      },
    };
  }, [user, router]);

  if (me.error && !(isApiError(me.error) && me.error.status === 401)) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <ErrorState error={me.error} onRetry={me.refetch} />
      </div>
    );
  }
  if (!value) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <LoadingState label="Opening your workspace" />
      </div>
    );
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
