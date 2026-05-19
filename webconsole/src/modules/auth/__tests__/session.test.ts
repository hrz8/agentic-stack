import { parseCookies } from 'oslo/cookie';
import { describe, expect, it, vi } from 'vitest';

import { SESSION_COOKIE } from '../constants';
import type { ExternalIdentity } from '../external/provider';
import { InMemoryUserIdentitiesRepository } from '../in-memory-repository';
import { AuthService } from '../service';

function makeResolver(opts?: { groupToTier?: (g: string[]) => 'superadmin' | 'member' }) {
  const userIdentities = new InMemoryUserIdentitiesRepository();
  const resolver = new AuthService({
    cookieSecret: 'a'.repeat(64),
    secure: true,
    userIdentities,
    groupToTier: opts?.groupToTier,
  });
  return { resolver, userIdentities };
}

function identity(overrides: Partial<ExternalIdentity> = {}): ExternalIdentity {
  return {
    provider: 'cognito',
    externalId: 'cognito-sub-abc',
    email: 'op@example.com',
    rawClaims: { sub: 'cognito-sub-abc', email: 'op@example.com' },
    ...overrides,
  };
}

describe('AuthService', () => {
  it('creates a session and roundtrips it via the cookie', async () => {
    const { resolver } = makeResolver();
    const { session, cookie } = await resolver.createSessionFromIdentity(identity());

    expect(session.email).toBe('op@example.com');
    expect(session.roleTier).toBe('member');
    expect(session.userId).toMatch(/^[0-9A-Z]{26}$/);

    const cookies = parseCookies(cookie);
    const token = cookies.get(SESSION_COOKIE);
    expect(token).toBeTruthy();

    const reconstructed = await resolver.getSessionFromCookieHeader(
      `${SESSION_COOKIE}=${token}`,
    );
    expect(reconstructed).toEqual(session);
  });

  it('returns null for missing cookies', async () => {
    const { resolver } = makeResolver();
    expect(await resolver.getSessionFromCookieHeader('')).toBeNull();
    expect(await resolver.getSessionFromCookieHeader(null)).toBeNull();
  });

  it('returns null for tampered JWTs', async () => {
    const { resolver } = makeResolver();
    const { cookie } = await resolver.createSessionFromIdentity(identity());
    const token = parseCookies(cookie).get(SESSION_COOKIE)!;
    const tampered = token.slice(0, -4) + 'AAAA';
    expect(
      await resolver.getSessionFromCookieHeader(`${SESSION_COOKIE}=${tampered}`),
    ).toBeNull();
  });

  it('returns null for JWTs signed with a different secret', async () => {
    const { resolver: a } = makeResolver();
    const b = new AuthService({
      cookieSecret: 'b'.repeat(64),
      secure: true,
      userIdentities: new InMemoryUserIdentitiesRepository(),
    });
    const { cookie } = await a.createSessionFromIdentity(identity());
    const token = parseCookies(cookie).get(SESSION_COOKIE)!;
    expect(
      await b.getSessionFromCookieHeader(`${SESSION_COOKIE}=${token}`),
    ).toBeNull();
  });

  it('promotes operators in the cognito:groups=superadmin group', async () => {
    const { resolver } = makeResolver();
    const { session } = await resolver.createSessionFromIdentity(
      identity({
        rawClaims: {
          sub: 'cognito-sub-abc',
          email: 'op@example.com',
          'cognito:groups': ['superadmin'],
        },
      }),
    );
    expect(session.roleTier).toBe('superadmin');
  });

  it('reuses an existing user on second sign-in (federation)', async () => {
    const { resolver, userIdentities } = makeResolver();
    const create = vi.spyOn(userIdentities, 'createUserAndIdentity');

    const first = await resolver.createSessionFromIdentity(identity());
    const second = await resolver.createSessionFromIdentity(identity());

    expect(first.session.userId).toBe(second.session.userId);
    expect(first.isNewUser).toBe(true);
    expect(second.isNewUser).toBe(false);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('emits a HttpOnly Secure SameSite=Lax host-only cookie', async () => {
    const { resolver } = makeResolver();
    const { cookie } = await resolver.createSessionFromIdentity(identity());

    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);
    expect(cookie).not.toMatch(/Domain=/i);
  });

  it('clearedCookie expires the cookie immediately', () => {
    const { resolver } = makeResolver();
    const cookie = resolver.clearedCookie();
    expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=`));
    expect(cookie).toMatch(/Max-Age=0/i);
  });
});
