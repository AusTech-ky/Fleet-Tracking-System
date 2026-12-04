'use client';
import { useEffect, useState } from 'react';
import { API_URL } from './config';

const KEY = 'fleet.token';
const REFRESH_KEY = 'fleet.refresh';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(KEY);
}
export function setToken(token: string) {
  window.localStorage.setItem(KEY, token);
}
export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(REFRESH_KEY);
}
/** Store a token pair from login / refresh. */
export function setTokens(accessToken: string, refreshToken?: string) {
  window.localStorage.setItem(KEY, accessToken);
  if (refreshToken) window.localStorage.setItem(REFRESH_KEY, refreshToken);
}
export function clearToken() {
  window.localStorage.removeItem(KEY);
  window.localStorage.removeItem(REFRESH_KEY);
}

export interface Identity { email: string; role: string }

/**
 * Who is signed in, read out of the access token.
 *
 * Display only — the signature is not checked here and must not be trusted
 * for anything beyond putting a name on the screen. Every real decision is
 * made by the server, which verifies the same token. This saves a `/me` round
 * trip for two strings the token is already carrying.
 */
export function identityFromToken(token: string | null): Identity | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    // base64url -> base64, then decode as UTF-8 so non-ASCII names survive.
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(b64).split('').map((ch) => '%' + ch.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
    );
    const claims = JSON.parse(json) as { email?: string; role?: string };
    return claims.email ? { email: claims.email, role: claims.role ?? '' } : null;
  } catch {
    return null;
  }
}

/** Reactive auth state for client components. */
export function useAuth() {
  const [token, setTok] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setTok(getToken());
    setReady(true);
  }, []);
  return {
    token,
    ready,
    isAuthed: !!token,
    identity: identityFromToken(token),
    login: (accessToken: string, refreshToken?: string) => {
      setTokens(accessToken, refreshToken);
      setTok(accessToken);
    },
    logout: () => {
      // Best-effort server-side revocation so the refresh token can't be reused.
      const refreshToken = getRefreshToken();
      if (refreshToken) {
        void fetch(`${API_URL}/auth/logout`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        }).catch(() => {});
      }
      clearToken();
      setTok(null);
    },
  };
}
