import type { UserRecord } from '#/modules/users/types';

import type {
  FindByExternalResult,
  LinkExternalIdentityCreatingUserInput,
  LinkIdentityInput,
  UserIdentitiesRepository,
  UserIdentityRecord,
} from './repository';

export class PostgresUserIdentitiesRepository implements UserIdentitiesRepository {
  async findByExternal(_opts: {
    provider: string;
    externalId: string;
  }): Promise<FindByExternalResult | null> {
    throw new Error('not implemented: PostgresUserIdentitiesRepository.findByExternal — see Epic 15');
  }

  async linkIdentity(_input: LinkIdentityInput): Promise<UserIdentityRecord> {
    throw new Error('not implemented: PostgresUserIdentitiesRepository.linkIdentity — see Epic 15');
  }

  async listForUser(_userId: string): Promise<UserIdentityRecord[]> {
    throw new Error('not implemented: PostgresUserIdentitiesRepository.listForUser — see Epic 15');
  }

  async linkExternalIdentityCreatingUser(
    _input: LinkExternalIdentityCreatingUserInput,
  ): Promise<{ user: UserRecord; identity: UserIdentityRecord }> {
    throw new Error('not implemented: PostgresUserIdentitiesRepository.linkExternalIdentityCreatingUser — see Epic 15');
  }
}
