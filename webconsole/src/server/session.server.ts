import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server';

import type { Session } from './session';

// TODO: replace plaintext JSON payload with a signed/encrypted cookie
// before this code is exposed to real users.
const SESSION_COOKIE = 'webconsole_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export function readSession(): Session | null {
  const raw = getCookie(SESSION_COOKIE);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<Session>;
    if (typeof parsed.email !== 'string') {
      return null;
    }
    return { email: parsed.email };
  } catch {
    return null;
  }
}

export function writeSession(session: Session): void {
  setCookie(SESSION_COOKIE, encodeURIComponent(JSON.stringify(session)), {
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
}

export function clearSessionCookie(): void {
  deleteCookie(SESSION_COOKIE, { path: '/' });
}
