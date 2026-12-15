'use client';

import { useEffect, useState } from 'react';

/**
 * Emailed links carry the token in the URL fragment, which browsers never send to servers or in
 * Referer headers. We read it once, then strip it from the address bar and history.
 */
export function useFragmentToken(): { token: string | null; ready: boolean } {
  const [state, setState] = useState<{ token: string | null; ready: boolean }>({ token: null, ready: false });
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (token) window.history.replaceState(null, '', window.location.pathname);
    // Reading browser-only state after hydration is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ token, ready: true });
  }, []);
  return state;
}
