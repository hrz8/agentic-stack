import { ulid } from 'ulid';
import { vi } from 'vitest';

import type { UsersRepository } from '#/modules/users/repository';
import type { UserRecord } from '#/modules/users/types';

import type {
  UserIdentitiesRepository,
  UserIdentityRecord,
} from '../repository';

type Store = {
  usersById: Map<string, UserRecord>;
  usersByEmail: Map<string, UserRecord>;
  identitiesByExternal: Map<string, { user: UserRecord; identity: UserIdentityRecord }>;
  identitiesByUser: Map<string, UserIdentityRecord[]>;
};

export type StubRepos = {
  users: UsersRepository;
  userIdentities: UserIdentitiesRepository;
};

export function makeStubRepos(): StubRepos {
  const store: Store = {
    usersById: new Map(),
    usersByEmail: new Map(),
    identitiesByExternal: new Map(),
    identitiesByUser: new Map(),
  };

  const users: UsersRepository = {
    create: vi.fn(),
    get: vi.fn(async (id: string) => store.usersById.get(id) ?? null),
    getByEmail: vi.fn(async (email: string) => store.usersByEmail.get(email.toLowerCase()) ?? null),
    list: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
  };

  const userIdentities: UserIdentitiesRepository = {
    findByExternal: vi.fn(async ({ provider, externalId }) =>
      store.identitiesByExternal.get(externalKey(provider, externalId)) ?? null),

    linkIdentity: vi.fn(async ({ userId, provider, externalId, externalEmail }) => {
      const user = store.usersById.get(userId);
      if (!user) {
        throw new Error(`stub: user ${userId} not in store`);
      }
      const now = new Date().toISOString();
      const record: UserIdentityRecord = {
        userId, provider, externalId, externalEmail, linkedAt: now, lastSeenAt: now,
      };
      store.identitiesByExternal.set(externalKey(provider, externalId), { user, identity: record });
      const list = store.identitiesByUser.get(userId) ?? [];
      list.push(record);
      store.identitiesByUser.set(userId, list);
      return record;
    }),

    listForUser: vi.fn(async (userId: string) => store.identitiesByUser.get(userId) ?? []),

    linkExternalIdentityCreatingUser: vi.fn(async ({ provider, externalId, email, roleTier }) => {
      const now = new Date().toISOString();
      const user: UserRecord = {
        userId: ulid(),
        email,
        displayName: null,
        roleTier,
        status: 'ACTIVE',
        createdAt: now,
      };
      const identity: UserIdentityRecord = {
        userId: user.userId,
        provider,
        externalId,
        externalEmail: email,
        linkedAt: now,
        lastSeenAt: now,
      };
      store.usersById.set(user.userId, user);
      store.usersByEmail.set(email.toLowerCase(), user);
      store.identitiesByExternal.set(externalKey(provider, externalId), { user, identity });
      store.identitiesByUser.set(user.userId, [identity]);
      return { user, identity };
    }),
  };

  return { users, userIdentities };
}

function externalKey(provider: string, externalId: string): string {
  return `${provider}#${externalId}`;
}
