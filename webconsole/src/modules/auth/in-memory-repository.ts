import { ulid } from 'ulid';

import type {
  UserIdentitiesRepository,
  UserIdentityRecord,
  UserRecord,
} from './repository';
import type { OperatorTier } from './types';

/**
 * In-memory `UserIdentitiesRepository` for local dev + tests. Epic 7
 * replaces this with a DynamoDB-backed impl behind the same interface.
 */
export class InMemoryUserIdentitiesRepository implements UserIdentitiesRepository {
  private readonly users = new Map<string, UserRecord>();
  private readonly identities = new Map<string, UserIdentityRecord>();

  async findByExternalId({
    provider,
    externalId,
  }: {
    provider: string;
    externalId: string;
  }): Promise<{ user: UserRecord; identity: UserIdentityRecord } | null> {
    const identity = this.identities.get(identityKey(provider, externalId));
    if (!identity) {
      return null;
    }
    const user = this.users.get(identity.userId);
    if (!user) {
      return null;
    }
    return { user, identity };
  }

  async createUserAndIdentity({
    provider,
    externalId,
    email,
    roleTier,
  }: {
    provider: string;
    externalId: string;
    email: string;
    roleTier: OperatorTier;
  }): Promise<UserRecord> {
    const user: UserRecord = { userId: ulid(), email, roleTier };
    this.users.set(user.userId, user);
    this.identities.set(identityKey(provider, externalId), {
      provider,
      externalId,
      userId: user.userId,
    });
    return user;
  }
}

function identityKey(provider: string, externalId: string): string {
  return `${provider}:${externalId}`;
}
