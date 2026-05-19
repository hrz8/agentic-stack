import { jwtVerify, SignJWT } from 'jose';
import { parseCookies, serializeCookie } from 'oslo/cookie';

import {
  JWT_ALG,
  JWT_AUDIENCE,
  JWT_ISSUER,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
} from './constants';
import type { ExternalIdentity } from './external/provider';
import type {
  UserIdentitiesRepository,
  UserRecord,
} from './repository';
import type { OperatorTier, Session } from './types';

export type ResponseHints = {
  setCookies?: string[];
  clearCookies?: string[];
};

export type CreateSessionResult = {
  session: Session;
  cookie: string;
  isNewUser: boolean;
};

export type AuthServiceConfig = {
  cookieSecret: string;
  secure: boolean;
  userIdentities: UserIdentitiesRepository;
  groupToTier?: (groups: string[]) => OperatorTier;
};

export class AuthService {
  private readonly keyPromise: Promise<Uint8Array>;
  private readonly secure: boolean;
  private readonly userIdentities: UserIdentitiesRepository;
  private readonly groupToTier: (groups: string[]) => OperatorTier;

  constructor(config: AuthServiceConfig) {
    this.keyPromise = Promise.resolve(new TextEncoder().encode(config.cookieSecret));
    this.secure = config.secure;
    this.userIdentities = config.userIdentities;
    this.groupToTier = config.groupToTier ?? defaultGroupToTier;
  }

  async getSession(request: Request): Promise<Session | null> {
    const cookies = parseCookies(request.headers.get('cookie') ?? '');
    const raw = cookies.get(SESSION_COOKIE);
    if (!raw) {
      return null;
    }
    return this.verifyToken(raw);
  }

  async getSessionFromCookieHeader(cookieHeader: string | null): Promise<Session | null> {
    const cookies = parseCookies(cookieHeader ?? '');
    const raw = cookies.get(SESSION_COOKIE);
    if (!raw) {
      return null;
    }
    return this.verifyToken(raw);
  }

  async createSessionFromIdentity(identity: ExternalIdentity): Promise<CreateSessionResult> {
    const existing = await this.userIdentities.findByExternalId({
      provider: identity.provider,
      externalId: identity.externalId,
    });

    let user: UserRecord;
    let isNewUser = false;
    if (existing) {
      user = existing.user;
    } else {
      const groups = extractGroups(identity.rawClaims);
      const roleTier = this.groupToTier(groups);
      user = await this.userIdentities.createUserAndIdentity({
        provider: identity.provider,
        externalId: identity.externalId,
        email: identity.email,
        roleTier,
      });
      isNewUser = true;
    }

    const session: Session = {
      userId: user.userId,
      email: user.email,
      roleTier: user.roleTier,
    };
    const cookie = await this.signCookie(session);
    return { session, cookie, isNewUser };
  }

  clearedCookie(): string {
    return serializeCookie(SESSION_COOKIE, '', {
      path: '/',
      httpOnly: true,
      secure: this.secure,
      sameSite: 'lax',
      maxAge: 0,
    });
  }

  private async verifyToken(token: string): Promise<Session | null> {
    try {
      const key = await this.keyPromise;
      const { payload } = await jwtVerify(token, key, {
        algorithms: [JWT_ALG],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      const sub = payload.sub;
      const email = payload['email'];
      const roleTier = payload['roleTier'];
      if (
        typeof sub !== 'string'
        || typeof email !== 'string'
        || (roleTier !== 'superadmin' && roleTier !== 'member')
      ) {
        return null;
      }
      return { userId: sub, email, roleTier };
    } catch {
      return null;
    }
  }

  private async signCookie(session: Session): Promise<string> {
    const key = await this.keyPromise;
    const token = await new SignJWT({
      email: session.email,
      roleTier: session.roleTier,
    })
      .setProtectedHeader({ alg: JWT_ALG })
      .setSubject(session.userId)
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
      .sign(key);

    return serializeCookie(SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      secure: this.secure,
      sameSite: 'lax',
      maxAge: SESSION_TTL_SECONDS,
    });
  }
}

function defaultGroupToTier(groups: string[]): OperatorTier {
  return groups.includes('superadmin') ? 'superadmin' : 'member';
}

function extractGroups(rawClaims: Record<string, unknown>): string[] {
  const groups = rawClaims['cognito:groups'];
  if (Array.isArray(groups)) {
    return groups.filter((g): g is string => typeof g === 'string');
  }
  return [];
}
