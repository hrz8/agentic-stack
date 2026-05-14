import { createRouter } from '@tanstack/react-router';

import type { Locale } from './i18n/locale';
import { getLocale } from './paraglide/runtime.js';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    context: { locale: getLocale() as Locale },
  });
}
