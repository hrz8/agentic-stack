import type { Request } from 'express';

import type { ActorResolver } from './types.js';

/**
 * Explicit X-Actor-Id header — for testing or custom auth systems
 * that resolve identity upstream and pass it as a header.
 */
export class HeaderActorResolver implements ActorResolver {
  private readonly key: string;

  constructor(key = 'x-actor-id') {
    this.key = key.toLowerCase();
  }

  resolve(req: Request): string | undefined {
    const value = req.headers[this.key];
    return typeof value === 'string' && value ? value : undefined;
  }
}
