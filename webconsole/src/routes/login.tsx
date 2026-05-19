import { createFileRoute } from '@tanstack/react-router';

import {
  serializeClearedProviderCookie,
  serializeProviderCookie,
} from '#/modules/auth/external/cognito/adapter';
import { getAuthProvider } from '#/modules/auth/registry';
import { NODE_ENV } from '#/server/_lib/config';

/**
 * `/login` — entry point into the AuthProvider flow.
 *
 * GET redirects the browser to the provider's hosted login page and
 * stores the OAuth state + PKCE verifier + returnTo in HttpOnly
 * cookies. The provider verifies these on `/auth/callback`.
 *
 * This is intentionally a server-only route — there is no UI. The
 * provider owns the actual login form (Cognito Hosted UI for v1).
 */
export const Route = createFileRoute('/login')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const returnTo = url.searchParams.get('returnTo') ?? '/console';

        const provider = getAuthProvider();
        const { authorizationURL, cookiesToSet } = await provider.initiate({ returnTo });

        const secure = NODE_ENV === 'production';
        const headers = new Headers({ location: authorizationURL });
        for (const cookie of cookiesToSet) {
          headers.append('set-cookie', serializeProviderCookie(cookie, { secure }));
        }
        return new Response(null, { status: 302, headers });
      },
    },
  },
});

// Tiny re-export to keep one shared cleared-cookie helper from getting
// pruned by tree-shaking before `/auth/callback` imports it.
export { serializeClearedProviderCookie };
