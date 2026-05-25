import { describe, expect, it } from 'vitest';

import type { ExternalIdentity } from '../external/provider';
import { AuthService } from '../service';
import { makeStubRepos } from './repo-stubs';

function buildService() {
  const { users, userIdentities } = makeStubRepos();
  const service = new AuthService({
    cookieSecret: 'a'.repeat(64),
    secure: false,
    users,
    userIdentities,
  });
  return { service, users, userIdentities };
}

function identity(overrides: Partial<ExternalIdentity> = {}): ExternalIdentity {
  return {
    provider: 'cognito',
    externalId: 'cognito-sub-1',
    email: 'op@example.com',
    rawClaims: { sub: 'cognito-sub-1', email: 'op@example.com' },
    ...overrides,
  };
}

describe('federation flow', () => {
  it('creates Users + UserIdentities atomically on first sign-in', async () => {
    const { service, users, userIdentities } = buildService();
    const { session, isNewUser } = await service.createSessionFromIdentity(identity());

    expect(isNewUser).toBe(true);
    expect(session.userId).toMatch(/^[0-9A-Z]{26}$/);
    const user = await users.get(session.userId);
    expect(user?.email).toBe('op@example.com');
    const found = await userIdentities.findByExternal({
      provider: 'cognito',
      externalId: 'cognito-sub-1',
    });
    expect(found?.user.userId).toBe(session.userId);
    expect(found?.identity.externalEmail).toBe('op@example.com');
  });

  it('reuses the same userId on second sign-in (same external id)', async () => {
    const { service } = buildService();
    const first = await service.createSessionFromIdentity(identity());
    const second = await service.createSessionFromIdentity(identity());
    expect(second.session.userId).toBe(first.session.userId);
    expect(second.isNewUser).toBe(false);
  });

  it('links a second provider identity to the same user when emails match', async () => {
    const { service, users, userIdentities } = buildService();
    const cognito = await service.createSessionFromIdentity(identity());

    const other = await service.createSessionFromIdentity(
      identity({
        provider: 'mock',
        externalId: 'mock-sub-9',
        rawClaims: { sub: 'mock-sub-9', email: 'op@example.com' },
      }),
    );

    expect(other.session.userId).toBe(cognito.session.userId);
    expect(other.isNewUser).toBe(false);
    const identities = await userIdentities.listForUser(cognito.session.userId);
    expect(identities.map((i) => i.provider).sort()).toEqual(['cognito', 'mock']);
    expect(await users.getByEmail('op@example.com')).not.toBeNull();
  });
});
