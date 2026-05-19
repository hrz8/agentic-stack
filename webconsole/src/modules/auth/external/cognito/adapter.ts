import { AmazonCognito, generateCodeVerifier, generateState } from 'arctic';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { parseCookies, serializeCookie } from 'oslo/cookie';

import {
  AuthCallbackError,
  type AuthProvider,
  type CallbackResult,
  type InitiateResult,
  type ProviderCookie,
} from '../provider';
import {
  DEFAULT_SCOPES,
  OAUTH_RETURN_TO_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_SECONDS,
  OAUTH_VERIFIER_COOKIE,
} from './constants';
import { toExternalIdentity } from './mapper';
import type { CognitoIdTokenClaims } from './types';

export type CognitoAuthProviderConfig = {
  domain: string;
  userPoolId: string;
  clientId: string;
  clientSecret: string | null;
  redirectURI: string;
  logoutURI: string;
  region: string;
  scopes?: string[];
  jwksUri?: string;
};

export class CognitoAuthProvider implements AuthProvider {
  private readonly cognito: AmazonCognito;
  private readonly issuer: string;
  private readonly logoutEndpoint: string;
  private readonly logoutURI: string;
  private readonly clientId: string;
  private readonly scopes: string[];
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(config: CognitoAuthProviderConfig) {
    this.cognito = new AmazonCognito(
      config.domain,
      config.clientId,
      config.clientSecret,
      config.redirectURI,
    );
    this.issuer = `https://cognito-idp.${config.region}.amazonaws.com/${config.userPoolId}`;
    this.logoutEndpoint = `https://${config.domain}/logout`;
    this.logoutURI = config.logoutURI;
    this.clientId = config.clientId;
    this.scopes = config.scopes ?? DEFAULT_SCOPES;

    const jwksUrl = new URL(config.jwksUri ?? `${this.issuer}/.well-known/jwks.json`);
    this.jwks = createRemoteJWKSet(jwksUrl);
  }

  async initiate({ returnTo }: { returnTo: string }): Promise<InitiateResult> {
    const state = generateState();
    const codeVerifier = generateCodeVerifier();
    const authorizationURL = this.cognito
      .createAuthorizationURL(state, codeVerifier, this.scopes)
      .toString();

    const cookiesToSet: ProviderCookie[] = [
      { name: OAUTH_STATE_COOKIE, value: state, maxAgeSeconds: OAUTH_STATE_TTL_SECONDS },
      { name: OAUTH_VERIFIER_COOKIE, value: codeVerifier, maxAgeSeconds: OAUTH_STATE_TTL_SECONDS },
      {
        name: OAUTH_RETURN_TO_COOKIE,
        value: sanitizeReturnTo(returnTo),
        maxAgeSeconds: OAUTH_STATE_TTL_SECONDS,
      },
    ];

    return { authorizationURL, cookiesToSet };
  }

  async handleCallback(request: Request): Promise<CallbackResult> {
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const error = url.searchParams.get('error');

    if (error) {
      throw new AuthCallbackError('provider_error', `Provider returned ${error}`);
    }
    if (!code || !state) {
      throw new AuthCallbackError('missing_params', 'Missing code or state');
    }

    const cookies = parseCookies(request.headers.get('cookie') ?? '');
    const storedState = cookies.get(OAUTH_STATE_COOKIE);
    const storedVerifier = cookies.get(OAUTH_VERIFIER_COOKIE);
    const storedReturnTo = cookies.get(OAUTH_RETURN_TO_COOKIE);

    if (!storedState || !storedVerifier) {
      throw new AuthCallbackError(
        'missing_state',
        'Auth flow state expired or cookies blocked',
      );
    }
    if (storedState !== state) {
      throw new AuthCallbackError('state_mismatch', 'OAuth state does not match');
    }

    const tokens = await this.cognito.validateAuthorizationCode(code, storedVerifier);
    const idToken = tokens.idToken();

    const claims = await this.verifyIdToken(idToken);
    const identity = toExternalIdentity(claims);

    return {
      identity,
      returnTo: sanitizeReturnTo(storedReturnTo ?? '/console'),
      cookiesToClear: [OAUTH_STATE_COOKIE, OAUTH_VERIFIER_COOKIE, OAUTH_RETURN_TO_COOKIE],
    };
  }

  getSignOutURL(): string {
    const url = new URL(this.logoutEndpoint);
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('logout_uri', this.logoutURI);
    return url.toString();
  }

  private async verifyIdToken(idToken: string): Promise<CognitoIdTokenClaims> {
    let payload: Record<string, unknown>;
    try {
      const result = await jwtVerify(idToken, this.jwks, {
        issuer: this.issuer,
        audience: this.clientId,
      });
      payload = result.payload as Record<string, unknown>;
    } catch (cause) {
      throw new AuthCallbackError('invalid_id_token', `ID token verification failed: ${String(cause)}`);
    }

    if (payload['token_use'] !== 'id') {
      throw new AuthCallbackError('wrong_token_use', 'Expected token_use=id');
    }

    const sub = payload['sub'];
    const email = payload['email'];
    if (typeof sub !== 'string' || typeof email !== 'string') {
      throw new AuthCallbackError('missing_claims', 'sub/email missing from ID token');
    }

    return { ...payload, sub, email } as CognitoIdTokenClaims;
  }
}

export function serializeProviderCookie(
  cookie: ProviderCookie,
  opts: { secure: boolean },
): string {
  return serializeCookie(cookie.name, cookie.value, {
    path: '/',
    httpOnly: true,
    secure: opts.secure,
    sameSite: 'lax',
    maxAge: cookie.maxAgeSeconds,
  });
}

export function serializeClearedProviderCookie(
  name: string,
  opts: { secure: boolean },
): string {
  return serializeCookie(name, '', {
    path: '/',
    httpOnly: true,
    secure: opts.secure,
    sameSite: 'lax',
    maxAge: 0,
  });
}

function sanitizeReturnTo(raw: string | undefined): string {
  if (!raw) {
    return '/console';
  }
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return '/console';
  }
  return raw;
}
