import { AWS_REGION, getMabConfig } from '../../../shared/config.js';
import { DynamoDBStore } from './dynamodb.js';
import { InMemoryStore } from './in-memory.js';
import { MemoStore } from './memo.js';

export type CachedToken = {
  token: string;
  /** Unix epoch millis */
  expiresAt: number;
};

export interface TokenStore {
  get: (key: string) => Promise<CachedToken | null>;
  set: (key: string, value: CachedToken) => Promise<void>;
}

export function createTokenStore(): TokenStore {
  const { MAB_TOKEN_STORE, MAB_OAUTH_TOKEN_TABLE } = getMabConfig();
  if (MAB_TOKEN_STORE === 'dynamodb') {
    return new MemoStore(new DynamoDBStore(MAB_OAUTH_TOKEN_TABLE!, AWS_REGION));
  }
  return new InMemoryStore();
}
