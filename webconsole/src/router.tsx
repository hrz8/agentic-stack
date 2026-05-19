import { createRouter } from '@tanstack/react-router';

import { getLocale } from './paraglide/runtime.js';
import { routeTree } from './routeTree.gen';
import type { Locale } from './shared/i18n/locale';

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    context: { locale: getLocale() as Locale },
  });
}

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    layout?: 'full-bleed';
  }
}
