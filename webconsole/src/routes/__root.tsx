import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Outlet,
  Scripts,
  useRouterState,
} from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Navbar } from '#/components/shared/Navbar';
import { Button } from '#/components/ui/button';
import { m } from '#/paraglide/messages.js';
import { getLocale } from '#/paraglide/runtime.js';
import { directionFor, type Locale } from '#/shared/i18n/locale';

import appCss from '../styles/app.css?url';

interface RootContext {
  locale: Locale;
}

export const Route = createRootRouteWithContext<RootContext>()({
  beforeLoad: () => ({ locale: getLocale() as Locale }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: m.app_brand() },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/favicon-180x180.png' },
      { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/favicon-192x192.png' },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootComponent() {
  const isFullBleed = useRouterState({
    select: (s) => s.matches.some((m) => m.staticData?.layout === 'full-bleed'),
  });

  if (isFullBleed) {
    return (
      <RootDocument>
        <Outlet />
      </RootDocument>
    );
  }

  return (
    <RootDocument>
      <Navbar />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <Outlet />
      </main>
    </RootDocument>
  );
}

function NotFoundComponent() {
  return (
    <section className="flex flex-col items-center py-16 text-center">
      <p className="text-sm font-medium text-muted-foreground">
        {m.not_found_code()}
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-foreground">
        {m.not_found_title()}
      </h1>
      <p className="mt-3 text-muted-foreground">
        {m.not_found_description()}
      </p>
      <Button asChild size="lg" className="mt-6">
        <Link to="/">{m.not_found_back_to_index()}</Link>
      </Button>
    </section>
  );
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const { locale } = Route.useRouteContext();
  return (
    <html lang={locale} dir={directionFor(locale)}>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}
