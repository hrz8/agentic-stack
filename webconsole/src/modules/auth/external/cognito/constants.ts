import { COOKIE_PREFIX } from '../../../../shared/constants';

export const OAUTH_STATE_COOKIE = `${COOKIE_PREFIX}_oauth_state`;
export const OAUTH_VERIFIER_COOKIE = `${COOKIE_PREFIX}_oauth_verifier`;
export const OAUTH_RETURN_TO_COOKIE = `${COOKIE_PREFIX}_oauth_return_to`;

export const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 minutes

export const DEFAULT_SCOPES = ['openid', 'email', 'profile'];
