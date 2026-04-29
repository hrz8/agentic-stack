import type { CachedToken, TokenStore } from './tokenStore.js';

export class InMemoryStore implements TokenStore {
  private readonly map = new Map<string, CachedToken>();

  async get(key: string): Promise<CachedToken | null> {
    return this.map.get(key) ?? null;
  }

  async set(key: string, value: CachedToken): Promise<void> {
    this.map.set(key, value);
  }
}
