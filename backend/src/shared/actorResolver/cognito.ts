import type { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';
import type { Request } from 'express';

import type { IdentityResolution } from './types.js';

import { Buffer } from 'node:buffer';
import { GetIdCommand } from '@aws-sdk/client-cognito-identity';

/**
 * Cognito-native resolver. Mirrors the three-tier priority used by the
 * AgentCore chat Lambda (infra/lib/constructs/chat-function.ts):
 *   1. Authenticated — Cognito ID token Bearer JWT → `sub` claim.
 *   2. Returning anonymous — `X-Identity-Id` header from a prior response.
 *   3. New anonymous — mint a fresh identityId via Cognito Identity Pool GetId.
 *
 * Async because step 3 hits Cognito over the network. Returns the full
 * triplet so callers can echo `identityId` back via `X-Identity-Id` and
 * signal freshness through `isNewIdentity`.
 *
 * Does NOT verify the JWT signature — do that in an upstream middleware.
 */
export class CognitoActorResolver {
  private readonly identityPoolId: string;
  private readonly client: CognitoIdentityClient;

  constructor(opts: { identityPoolId: string; client: CognitoIdentityClient }) {
    this.identityPoolId = opts.identityPoolId;
    this.client = opts.client;
  }

  async resolve(req: Request): Promise<IdentityResolution> {
    let identityId = readHeader(req, 'x-identity-id');
    let actorId: string | undefined;
    let isNewIdentity = false;

    const auth = req.headers.authorization;
    if (auth?.startsWith('Bearer ')) {
      try {
        const payload = JSON.parse(
          Buffer.from(auth.slice(7).split('.')[1]!, 'base64').toString(),
        );
        if (typeof payload.sub === 'string' && payload.sub) {
          actorId = payload.sub;
        }
      } catch {
        // Invalid token — fall through to anonymous flow
      }
    }

    if (!actorId && !identityId) {
      const { IdentityId } = await this.client.send(
        new GetIdCommand({ IdentityPoolId: this.identityPoolId }),
      );
      identityId = IdentityId;
      isNewIdentity = true;
    }

    return { actorId: actorId ?? identityId, identityId, isNewIdentity };
  }
}

function readHeader(req: Request, key: string): string | undefined {
  const value = req.headers[key];
  return typeof value === 'string' && value ? value : undefined;
}
