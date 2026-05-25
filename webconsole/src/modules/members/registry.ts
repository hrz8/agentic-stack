import { InMemoryMembersRepository } from './in-memory-repository';
import type { MembersRepository } from './repository';

let membersRepoSingleton: MembersRepository | undefined;

export function getMembersRepository(): MembersRepository {
  if (membersRepoSingleton) {
    return membersRepoSingleton;
  }
  // TODO(memberships): swap to the real repo once the TenantMemberships table exists.
  membersRepoSingleton = new InMemoryMembersRepository();
  return membersRepoSingleton;
}

export function __setMembersRepository(repo: MembersRepository | undefined): void {
  membersRepoSingleton = repo;
}
