import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { THEME_COOKIE, THEME_TTL_SECONDS } from '#/modules/theme/constants';
import { getThemeService } from '#/modules/theme/registry';
import type { Theme } from '#/modules/theme/types';
import { NODE_ENV } from '#/server/_lib/config';
import { safe } from '#/server/_lib/safe-handler';
import { zodInput } from '#/server/_lib/zod-input';

export const getThemeServerFn = createServerFn({ method: 'GET' }).handler(
  safe('theme.get', async (): Promise<Theme> => {
    const { getCookie } = await import('@tanstack/react-start/server');
    return getThemeService().parse(getCookie(THEME_COOKIE));
  }),
);

export const setThemeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(zodInput(z.object({ theme: z.enum(['light', 'dark']) })))
  .handler(
    safe('theme.set', async ({ data }) => {
      const { setCookie } = await import('@tanstack/react-start/server');
      setCookie(THEME_COOKIE, data.theme, {
        path: '/',
        httpOnly: false,
        secure: NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: THEME_TTL_SECONDS,
      });
      return { ok: true as const };
    }),
  );
