import { createServerFn } from '@tanstack/react-start';
import { setCookie } from '@tanstack/react-start/server';
import { z } from 'zod';

import { LOCALE_COOKIE, LOCALE_TTL_SECONDS } from './constants';
import { locales } from './locale';

const localeSchema = z.enum(locales);

export const setLocaleServerFn = createServerFn({ method: 'POST' })
  .inputValidator((raw: unknown) => localeSchema.parse(raw))
  .handler(({ data }) => {
    setCookie(LOCALE_COOKIE, data, {
      path: '/',
      maxAge: LOCALE_TTL_SECONDS,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  });
