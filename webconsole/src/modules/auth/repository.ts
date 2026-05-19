import type { OperatorTier } from './types';

export type UserRecord = {
  userId: string;
  email: string;
  roleTier: OperatorTier;
};

export type UserIdentityRecord = {
  provider: string;
  externalId: string;
  userId: string;
};

export interface UserIdentitiesRepository {
  findByExternalId(opts: {
    provider: string;
    externalId: string;
  }): Promise<{ user: UserRecord; identity: UserIdentityRecord } | null>;
  createUserAndIdentity(opts: {
    provider: string;
    externalId: string;
    email: string;
    roleTier: OperatorTier;
  }): Promise<UserRecord>;
}
