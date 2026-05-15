import { createServerFn } from '@tanstack/react-start';
import { setCookie } from '@tanstack/react-start/server';
import { z } from 'zod';

import { locales } from './locale';

const COOKIE_NAME = 'webconsole_locale';
const COOKIE_MAX_AGE_SECONDS = 34_560_000;

const localeSchema = z.enum(locales);

export const setLocaleServerFn = createServerFn({ method: 'POST' })
  .inputValidator((raw: unknown) => localeSchema.parse(raw))
  .handler(({ data }) => {
    setCookie(COOKIE_NAME, data, {
      path: '/',
      maxAge: COOKIE_MAX_AGE_SECONDS,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  });
