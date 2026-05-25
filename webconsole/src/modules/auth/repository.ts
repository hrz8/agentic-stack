import type { UserRecord } from '#/modules/users/types';

import type { OperatorTier } from './types';

export type UserIdentityRecord = {
  userId: string;
  provider: string;
  externalId: string;
  externalEmail: string;
  linkedAt: string;
  lastSeenAt: string;
};

export type LinkIdentityInput = {
  userId: string;
  provider: string;
  externalId: string;
  externalEmail: string;
};

export type LinkExternalIdentityCreatingUserInput = {
  provider: string;
  externalId: string;
  email: string;
  roleTier: OperatorTier;
};

export type FindByExternalResult = {
  user: UserRecord;
  identity: UserIdentityRecord;
};

export interface UserIdentitiesRepository {
  findByExternal(opts: {
    provider: string;
    externalId: string;
  }): Promise<FindByExternalResult | null>;

  linkIdentity(input: LinkIdentityInput): Promise<UserIdentityRecord>;

  listForUser(userId: string): Promise<UserIdentityRecord[]>;

  // Must be atomic: a partial write leaves an orphaned Users or UserIdentities row.
  linkExternalIdentityCreatingUser(
    input: LinkExternalIdentityCreatingUserInput,
  ): Promise<{ user: UserRecord; identity: UserIdentityRecord }>;
}
