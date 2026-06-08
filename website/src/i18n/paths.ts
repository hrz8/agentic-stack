import type { Locale } from './types.js';
import { LOCALE_PATHS, LOCALES } from './types.js';

export function stripLocalePrefix(pathname: string): string {
  for (const code of LOCALES) {
    const prefix = LOCALE_PATHS[code];
    if (!prefix) {
      continue;
    }
    if (pathname === `/${prefix}` || pathname === `/${prefix}/`) {
      return '/';
    }
    if (pathname.startsWith(`/${prefix}/`)) {
      return pathname.slice(`/${prefix}`.length);
    }
  }
  return pathname;
}

export function localizedPath(pathname: string, target: Locale): string {
  const stripped = stripLocalePrefix(pathname);
  const prefix = LOCALE_PATHS[target];
  if (!prefix) {
    return stripped;
  }
  if (stripped === '/') {
    return `/${prefix}/`;
  }
  return `/${prefix}${stripped}`;
}

export function absoluteLocaleUrl(pathname: string, target: Locale, origin: string): string {
  const path = localizedPath(pathname, target);
  return new URL(path, origin).toString();
}
