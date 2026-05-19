import { createFileRoute } from '@tanstack/react-router';

import { serializeClearedProviderCookie } from '#/modules/auth/external/cognito/adapter';
import { AuthCallbackError } from '#/modules/auth/external/provider';
import { getAuthProvider, getAuthService } from '#/modules/auth/registry';
import { NODE_ENV } from '#/server/_lib/config';

/**
 * `/auth/callback` — OIDC redirect target.
 *
 * Verifies the OAuth state + PKCE + ID token via `AuthProvider`, then
 * federates the resulting `ExternalIdentity` into our local `Users`
 * table via `AuthService` and mints a session JWT cookie.
 *
 * On any verification failure the browser is bounced back to /sign-in
 * with a generic `?error=…` flag. We deliberately don't leak the
 * specific reason — the route logs it server-side; the UI says
 * "something went wrong, please try again."
 */
export const Route = createFileRoute('/auth/callback')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const provider = getAuthProvider();
        const resolver = getAuthService();
        const secure = NODE_ENV === 'production';

        try {
          const { identity, returnTo, cookiesToClear } = await provider.handleCallback(request);
          const { cookie } = await resolver.createSessionFromIdentity(identity);

          const headers = new Headers({ location: returnTo });
          headers.append('set-cookie', cookie);
          for (const name of cookiesToClear) {
            headers.append('set-cookie', serializeClearedProviderCookie(name, { secure }));
          }
          return new Response(null, { status: 302, headers });
        } catch (err) {
          const code = err instanceof AuthCallbackError ? err.code : 'unknown';
          console.error('[auth/callback] failed', { code, err });
          return new Response(null, {
            status: 302,
            headers: { location: `/sign-in?error=${encodeURIComponent(code)}` },
          });
        }
      },
    },
  },
});
