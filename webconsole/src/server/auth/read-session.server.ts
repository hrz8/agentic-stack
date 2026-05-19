import { getCookie, getRequest } from '@tanstack/react-start/server';

import { SESSION_COOKIE } from '#/modules/auth/constants';
import { getAuthService } from '#/modules/auth/registry';
import type { Session } from '#/modules/auth/types';

export async function readSession(): Promise<Session | null> {
  const resolver = getAuthServiceSafe();
  if (!resolver) {
    return null;
  }

  const cookieHeader = readCookieHeader();
  if (cookieHeader !== undefined) {
    return resolver.getSessionFromCookieHeader(cookieHeader);
  }

  const raw = getCookie(SESSION_COOKIE);
  if (!raw) {
    return null;
  }
  return resolver.getSessionFromCookieHeader(`${SESSION_COOKIE}=${raw}`);
}

function readCookieHeader(): string | undefined {
  try {
    const request = getRequest();
    return request.headers.get('cookie') ?? '';
  } catch {
    return undefined;
  }
}

function getAuthServiceSafe(): ReturnType<typeof getAuthService> | null {
  try {
    return getAuthService();
  } catch {
    return null;
  }
}

