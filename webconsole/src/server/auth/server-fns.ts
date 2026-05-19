import { redirect } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';

import type { Session } from '#/modules/auth/types';

export const getSessionServerFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<Session | null> => {
    const { readSession } = await import('./read-session.server');
    return readSession();
  },
);

export const requireSessionServerFn = createServerFn({ method: 'GET' })
  .inputValidator((raw: unknown) => {
    if (raw && typeof raw === 'object' && 'pathname' in raw) {
      const p = (raw as { pathname: unknown }).pathname;
      return { pathname: typeof p === 'string' ? p : '/console' };
    }
    return { pathname: '/console' };
  })
  .handler(async ({ data }): Promise<Session> => {
    const { readSession } = await import('./read-session.server');
    const session = await readSession();
    if (!session) {
      throw redirect({
        to: '/sign-in',
        search: { returnTo: data.pathname, error: undefined },
      });
    }
    return session;
  });
