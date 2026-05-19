export type ExternalIdentity = {
  provider: string;
  externalId: string;
  email: string;
  rawClaims: Record<string, unknown>;
};

export type ProviderCookie = {
  name: string;
  value: string;
  maxAgeSeconds: number;
};

export type InitiateResult = {
  authorizationURL: string;
  cookiesToSet: ProviderCookie[];
};

export type CallbackResult = {
  identity: ExternalIdentity;
  returnTo: string;
  cookiesToClear: string[];
};

export interface AuthProvider {
  /** Build the redirect URL to the provider's hosted login page. */
  initiate(opts: { returnTo: string }): Promise<InitiateResult>;

  /**
   * Verify the OAuth code + state and return the `ExternalIdentity`.
   *
   * Reads `code` / `state` from the URL and `state` / `codeVerifier` /
   * `returnTo` from cookies on the request — those were set during
   * `initiate`. Throws `AuthCallbackError` on any verification failure.
   */
  handleCallback(request: Request): Promise<CallbackResult>;

  /**
   * Build the provider sign-out URL. The route is still responsible for
   * clearing the local session cookie before redirecting.
   */
  getSignOutURL(): string;
}

export class AuthCallbackError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'AuthCallbackError';
  }
}
