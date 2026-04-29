import type { CachedToken, TokenStore } from './tokenStore.js';

export class MemoStore implements TokenStore {
  private readonly local = new Map<string, CachedToken>();

  constructor(private readonly inner: TokenStore) {}

  async get(key: string): Promise<CachedToken | null> {
    const now = Date.now();
    const hit = this.local.get(key);
    if (hit && hit.expiresAt > now) {
      return hit;
    }
    const remote = await this.inner.get(key);
    if (remote && remote.expiresAt > now) {
      this.local.set(key, remote);
      return remote;
    }
    if (hit) {
      this.local.delete(key);
    }
    return null;
  }

  async set(key: string, value: CachedToken): Promise<void> {
    this.local.set(key, value);
    await this.inner.set(key, value);
  }
}
