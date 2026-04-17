import type { ActorResolver } from './types.js';

import { CognitoIdentityClient } from '@aws-sdk/client-cognito-identity';

import {
  ACTOR_RESOLVER,
  AWS_REGION,
  COGNITO_IDENTITY_POOL_ID,
} from '../config.js';
import { CognitoActorResolver } from './cognito.js';
import { HeaderActorResolver } from './header.js';
import { JwtSubActorResolver } from './jwt.js';

/**
 * Builds the single resolver used by the chat route, selected by
 * `ACTOR_RESOLVER` env var. Cognito requires `COGNITO_IDENTITY_POOL_ID`,
 * which is enforced by the config schema — so the non-null assertion here
 * is safe at runtime.
 */
export function createResolver(): ActorResolver | CognitoActorResolver {
  switch (ACTOR_RESOLVER) {
    case 'cognito':
      return new CognitoActorResolver({
        identityPoolId: COGNITO_IDENTITY_POOL_ID!,
        client: new CognitoIdentityClient({ region: AWS_REGION }),
      });
    case 'jwt':
      return new JwtSubActorResolver();
    case 'header':
    default:
      return new HeaderActorResolver();
  }
}
