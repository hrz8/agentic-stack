import { COOKIE_PREFIX } from '../../shared/constants';

export const SESSION_COOKIE = `${COOKIE_PREFIX}_session`;

export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export const JWT_ALG = 'HS256';
export const JWT_AUDIENCE = 'webconsole';
export const JWT_ISSUER = 'twai-webconsole';
