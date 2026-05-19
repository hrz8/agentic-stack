import type { ExternalIdentity } from '../provider';
import type { CognitoIdTokenClaims } from './types';

export function toExternalIdentity(claims: CognitoIdTokenClaims): ExternalIdentity {
  return {
    provider: 'cognito',
    externalId: claims.sub,
    email: claims.email,
    rawClaims: claims,
  };
}
