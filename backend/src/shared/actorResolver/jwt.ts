import type { Request } from 'express';

import type { ActorResolver } from './types.js';

import { Buffer } from 'node:buffer';

/**
 * JWT Bearer token — decodes the payload and extracts the `sub` claim.
 * Works with Cognito User Pool tokens, Auth0, Okta, or any issuer.
 * Does NOT verify the signature — verification should happen in middleware.
 */
export class JwtSubActorResolver implements ActorResolver {
  resolve(req: Request): string | undefined {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
      return undefined;
    }

    try {
      const payload = JSON.parse(Buffer.from(auth.slice(7).split('.')[1]!, 'base64').toString());
      return typeof payload.sub === 'string' ? payload.sub : undefined;
    } catch {
      return undefined;
    }
  }
}
