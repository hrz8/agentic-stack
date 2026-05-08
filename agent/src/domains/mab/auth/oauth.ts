import axios from 'axios';

import { getAgentConfig } from '../../../shared/config/index.js';
import { AppError, ERROR_CODE, HTTP_STATUS } from '../../../shared/errors.js';
import { createTokenStore } from './tokenStore.js';

const mabConfig = getAgentConfig('mab/booking');
const store = createTokenStore();

const EXPIRY_SAFETY_MS = 60_000;

const inflight = new Map<string, Promise<string>>();

type TokenResponse = {
  access_token: string;
  expires_in?: number;
};

export async function acquireOAuthToken(apiVersion: string): Promise<string> {
  const {
    MAB_OAUTH_CLIENT_ID,
    MAB_OAUTH_CLIENT_SECRET,
    MAB_OAUTH_TOKEN_URL,
    MAB_APIM_SUBSCRIPTION_KEY,
  } = mabConfig;

  if (!MAB_OAUTH_CLIENT_ID || !MAB_OAUTH_CLIENT_SECRET || !MAB_OAUTH_TOKEN_URL) {
    throw new AppError(
      ERROR_CODE.MAB_CONFIG_MISSING,
      'MAB OAuth credentials are not configured',
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    );
  }
  // Key scopes cache by credential + api-version so different environments
  // (or a future multi-tenant setup) don't collide.
  const cacheKey = `mab::${MAB_OAUTH_CLIENT_ID}::${apiVersion}`;

  const cached = await store.get(cacheKey);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.token;
  }

  const pending = inflight.get(cacheKey);
  if (pending) {
    return pending;
  }

  const promise = (async () => {
    const body = new URLSearchParams({
      client_id: MAB_OAUTH_CLIENT_ID,
      client_secret: MAB_OAUTH_CLIENT_SECRET,
      grant_type: 'client_credentials',
    });

    try {
      const { data } = await axios.post<TokenResponse>(
        MAB_OAUTH_TOKEN_URL,
        body.toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            ...(MAB_APIM_SUBSCRIPTION_KEY
              ? { 'Ocp-Apim-Subscription-Key': MAB_APIM_SUBSCRIPTION_KEY }
              : {}),
            'Api-Version': apiVersion,
          },
          timeout: 15_000,
        },
      );

      if (!data?.access_token) {
        throw new AppError(
          ERROR_CODE.MAB_OAUTH_FAILED,
          'OAuth response did not contain an access_token',
          HTTP_STATUS.BAD_GATEWAY,
        );
      }

      const expiresInSec = data.expires_in ?? 3600;
      await store.set(cacheKey, {
        token: data.access_token,
        expiresAt: Date.now() + expiresInSec * 1000 - EXPIRY_SAFETY_MS,
      });

      return data.access_token;
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(
        ERROR_CODE.MAB_OAUTH_FAILED,
        err instanceof Error ? err.message : String(err),
        HTTP_STATUS.BAD_GATEWAY,
      );
    } finally {
      inflight.delete(cacheKey);
    }
  })();

  inflight.set(cacheKey, promise);
  return promise;
}
