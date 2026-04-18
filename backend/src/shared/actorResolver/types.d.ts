import type { Request } from 'express';

export interface ActorResolver {
  resolve: (req: Request) => string | undefined;
}

export interface IdentityResolution {
  actorId?: string;
  identityId?: string;
  isNewIdentity: boolean;
}
