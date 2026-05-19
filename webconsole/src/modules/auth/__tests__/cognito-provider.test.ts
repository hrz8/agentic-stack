import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { parseCookies, serializeCookie } from 'oslo/cookie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CognitoAuthProvider,
  serializeProviderCookie,
} from '../external/cognito/adapter';
import {
  AuthCallbackError,
} from '../external/provider';

const REGION = 'us-east-1';
const POOL_ID = 'us-east-1_testpool';
const CLIENT_ID = 'test-client-id';
const ISSUER = `https://cognito-idp.${REGION}.amazonaws.com/${POOL_ID}`;
const JWKS_URL = 'https://jwks.test.local/jwks.json';

let publicKey: Awaited<ReturnType<typeof generateKeyPair>>['publicKey'];
let privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
let jwk: Record<string, unknown>;
let originalFetch: typeof fetch;

beforeEach(async () => {
  const pair = await generateKeyPair('RS256', { extractable: true });
  publicKey = pair.publicKey;
  privateKey = pair.privateKey;
  const exported = await exportJWK(publicKey);
  jwk = { ...exported, kid: 'test-kid', alg: 'RS256', use: 'sig' };
  originalFetch = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

function mockFetch(idToken: string) {
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url === JWKS_URL) {
      return new Response(JSON.stringify({ keys: [jwk] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.endsWith('/oauth2/token')) {
      return new Response(
        JSON.stringify({
          token_type: 'Bearer',
          access_token: 'access-stub',
          id_token: idToken,
          refresh_token: 'refresh-stub',
          expires_in: 3600,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    throw new Error(`Unmocked fetch: ${url}`);
  }) as unknown as typeof fetch;
}

async function signIdToken(overrides: Record<string, unknown> = {}, opts?: { expiresIn?: string }) {
  return new SignJWT({
    token_use: 'id',
    email: 'op@example.com',
    'cognito:groups': ['superadmin'],
    ...overrides,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
    .setSubject('cognito-sub-123')
    .setIssuer(ISSUER)
    .setAudience(CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime(opts?.expiresIn ?? '5m')
    .sign(privateKey);
}

function buildProvider() {
  return new CognitoAuthProvider({
    domain: 'auth.test.local',
    userPoolId: POOL_ID,
    clientId: CLIENT_ID,
    clientSecret: null,
    redirectURI: 'https://app.test.local/auth/callback',
    logoutURI: 'https://app.test.local/',
    region: REGION,
    jwksUri: JWKS_URL,
  });
}

describe('CognitoAuthProvider.initiate', () => {
  it('returns a Cognito authorize URL with state + PKCE cookies', async () => {
    const provider = buildProvider();
    const { authorizationURL, cookiesToSet } = await provider.initiate({
      returnTo: '/console/acme',
    });

    const url = new URL(authorizationURL);
    expect(url.hostname).toBe('auth.test.local');
    expect(url.pathname).toBe('/oauth2/authorize');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe(CLIENT_ID);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBeTruthy();
    expect(url.searchParams.get('scope')).toContain('openid');

    const names = cookiesToSet.map((c) => c.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'webconsole_oauth_state',
        'webconsole_oauth_verifier',
        'webconsole_oauth_return_to',
      ]),
    );
    const returnToCookie = cookiesToSet.find((c) => c.name === 'webconsole_oauth_return_to');
    expect(returnToCookie?.value).toBe('/console/acme');
  });

  it('rejects absolute/protocol-relative returnTo as an open-redirect guard', async () => {
    const provider = buildProvider();
    const { cookiesToSet } = await provider.initiate({ returnTo: '//evil.example.com/' });
    const returnToCookie = cookiesToSet.find((c) => c.name === 'webconsole_oauth_return_to');
    expect(returnToCookie?.value).toBe('/console');
  });
});

describe('CognitoAuthProvider.handleCallback', () => {
  function buildCallbackRequest({
    code = 'auth-code',
    state = 'abc',
    cookieState = 'abc',
    cookieVerifier = 'verifier-value',
    cookieReturnTo = '/console',
  }: Partial<{
    code: string;
    state: string;
    cookieState: string;
    cookieVerifier: string;
    cookieReturnTo: string;
  }> = {}) {
    const url = new URL('https://app.test.local/auth/callback');
    url.searchParams.set('code', code);
    url.searchParams.set('state', state);
    const cookieHeader = [
      serializeCookie('webconsole_oauth_state', cookieState, { path: '/' }),
      serializeCookie('webconsole_oauth_verifier', cookieVerifier, { path: '/' }),
      serializeCookie('webconsole_oauth_return_to', cookieReturnTo, { path: '/' }),
    ].join('; ');
    return new Request(url, { headers: { cookie: cookieHeader } });
  }

  it('verifies a valid ID token and returns the external identity', async () => {
    const idToken = await signIdToken();
    mockFetch(idToken);

    const provider = buildProvider();
    const result = await provider.handleCallback(buildCallbackRequest());

    expect(result.identity.provider).toBe('cognito');
    expect(result.identity.externalId).toBe('cognito-sub-123');
    expect(result.identity.email).toBe('op@example.com');
    expect(result.identity.rawClaims['cognito:groups']).toEqual(['superadmin']);
    expect(result.returnTo).toBe('/console');
    expect(result.cookiesToClear).toEqual(
      expect.arrayContaining([
        'webconsole_oauth_state',
        'webconsole_oauth_verifier',
        'webconsole_oauth_return_to',
      ]),
    );
  });

  it('rejects a mismatched OAuth state (CSRF guard)', async () => {
    mockFetch(await signIdToken());
    const provider = buildProvider();

    await expect(
      provider.handleCallback(
        buildCallbackRequest({ state: 'attacker', cookieState: 'victim' }),
      ),
    ).rejects.toMatchObject({
      name: 'AuthCallbackError',
      code: 'state_mismatch',
    });
  });

  it('rejects when the state cookie is missing entirely', async () => {
    mockFetch(await signIdToken());
    const provider = buildProvider();

    const url = new URL('https://app.test.local/auth/callback');
    url.searchParams.set('code', 'auth-code');
    url.searchParams.set('state', 'abc');
    const request = new Request(url, { headers: { cookie: '' } });

    await expect(provider.handleCallback(request)).rejects.toMatchObject({
      code: 'missing_state',
    });
  });

  it('rejects an expired ID token', async () => {
    const idToken = await signIdToken({}, { expiresIn: '-1m' });
    mockFetch(idToken);

    const provider = buildProvider();

    await expect(provider.handleCallback(buildCallbackRequest())).rejects
      .toBeInstanceOf(AuthCallbackError);
  });

  it('rejects an ID token with the wrong audience', async () => {
    const wrongAudToken = await new SignJWT({
      token_use: 'id',
      email: 'op@example.com',
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
      .setSubject('cognito-sub-123')
      .setIssuer(ISSUER)
      .setAudience('not-our-client')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    mockFetch(wrongAudToken);

    const provider = buildProvider();
    await expect(provider.handleCallback(buildCallbackRequest())).rejects
      .toBeInstanceOf(AuthCallbackError);
  });

  it('rejects a token with token_use != id', async () => {
    const accessToken = await new SignJWT({
      token_use: 'access',
      email: 'op@example.com',
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
      .setSubject('cognito-sub-123')
      .setIssuer(ISSUER)
      .setAudience(CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
    mockFetch(accessToken);

    const provider = buildProvider();
    await expect(provider.handleCallback(buildCallbackRequest())).rejects.toMatchObject({
      code: 'wrong_token_use',
    });
  });
});

describe('CognitoAuthProvider.getSignOutURL', () => {
  it('builds the Cognito hosted-UI logout URL', () => {
    const provider = buildProvider();
    const url = new URL(provider.getSignOutURL());
    expect(url.origin).toBe('https://auth.test.local');
    expect(url.pathname).toBe('/logout');
    expect(url.searchParams.get('client_id')).toBe(CLIENT_ID);
    expect(url.searchParams.get('logout_uri')).toBe('https://app.test.local/');
  });
});

describe('serializeProviderCookie', () => {
  it('emits HttpOnly+Secure+SameSite=Lax host-only cookies', () => {
    const serialized = serializeProviderCookie(
      { name: 'webconsole_oauth_state', value: 'abc', maxAgeSeconds: 600 },
      { secure: true },
    );
    expect(serialized).toMatch(/HttpOnly/i);
    expect(serialized).toMatch(/Secure/i);
    expect(serialized).toMatch(/SameSite=Lax/i);
    expect(serialized).toMatch(/Path=\//i);
    expect(serialized).not.toMatch(/Domain=/i);
    expect(parseCookies(serialized).get('webconsole_oauth_state')).toBe('abc');
  });
});

