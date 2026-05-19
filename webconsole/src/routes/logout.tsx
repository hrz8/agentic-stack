import { createFileRoute } from '@tanstack/react-router';

import { getAuthProvider, getAuthService } from '#/modules/auth/registry';

/**
 * `/logout` — clear the local session cookie and bounce to the
 * provider sign-out URL. The provider then redirects back to
 * `COGNITO_LOGOUT_URL` (post-logout landing — usually `/`).
 *
 * Implemented as a server route so the response can set the
 * cleared-cookie header inline with the 302; there is no UI.
 */
export const Route = createFileRoute('/logout')({
  server: {
    handlers: {
      GET: async () => {
        const provider = getAuthProvider();
        const resolver = getAuthService();

        const headers = new Headers({ location: provider.getSignOutURL() });
        headers.append('set-cookie', resolver.clearedCookie());
        return new Response(null, { status: 302, headers });
      },
      POST: async () => {
        const provider = getAuthProvider();
        const resolver = getAuthService();

        const headers = new Headers({ location: provider.getSignOutURL() });
        headers.append('set-cookie', resolver.clearedCookie());
        return new Response(null, { status: 302, headers });
      },
    },
  },
});
