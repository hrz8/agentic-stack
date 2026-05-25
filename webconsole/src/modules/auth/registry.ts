import { getUsersRepository } from '#/modules/users/registry';
import {
  AUTH_PROVIDER,
  COGNITO_CALLBACK_URL,
  COGNITO_LOGOUT_URL,
  COGNITO_USER_POOL_CLIENT_ID,
  COGNITO_USER_POOL_DOMAIN,
  COGNITO_USER_POOL_ID,
  DB_DIALECT,
  DYNAMODB_USER_IDENTITIES_TABLE,
  DYNAMODB_USERS_TABLE,
  NODE_ENV,
  SESSION_COOKIE_SECRET,
} from '#/server/_lib/config';

import { DynamoUserIdentitiesRepository } from './dynamo-repository';
import { CognitoAuthProvider } from './external/cognito/adapter';
import type { AuthProvider } from './external/provider';
import { PostgresUserIdentitiesRepository } from './postgres-repository';
import type { UserIdentitiesRepository } from './repository';
import { AuthService } from './service';

let authProviderSingleton: AuthProvider | undefined;
let authServiceSingleton: AuthService | undefined;
let userIdentitiesRepoSingleton: UserIdentitiesRepository | undefined;

export function getAuthProvider(): AuthProvider {
  if (authProviderSingleton) {
    return authProviderSingleton;
  }
  switch (AUTH_PROVIDER) {
    case 'cognito':
      authProviderSingleton = buildCognitoProvider();
      return authProviderSingleton;
    default:
      throw new Error(`Unknown AUTH_PROVIDER: ${AUTH_PROVIDER satisfies never}`);
  }
}

export function getAuthService(): AuthService {
  if (authServiceSingleton) {
    return authServiceSingleton;
  }
  if (!SESSION_COOKIE_SECRET) {
    throw new Error('SESSION_COOKIE_SECRET is required to build AuthService');
  }
  authServiceSingleton = new AuthService({
    cookieSecret: SESSION_COOKIE_SECRET,
    secure: NODE_ENV === 'production',
    users: getUsersRepository(),
    userIdentities: getUserIdentitiesRepository(),
  });
  return authServiceSingleton;
}

export function getUserIdentitiesRepository(): UserIdentitiesRepository {
  if (userIdentitiesRepoSingleton) {
    return userIdentitiesRepoSingleton;
  }
  userIdentitiesRepoSingleton = buildUserIdentitiesRepository();
  return userIdentitiesRepoSingleton;
}

function buildUserIdentitiesRepository(): UserIdentitiesRepository {
  switch (DB_DIALECT) {
    case 'dynamodb':
      if (!DYNAMODB_USER_IDENTITIES_TABLE || !DYNAMODB_USERS_TABLE) {
        throw new Error(
          'DB_DIALECT=dynamodb requires DYNAMODB_USER_IDENTITIES_TABLE and DYNAMODB_USERS_TABLE',
        );
      }
      return new DynamoUserIdentitiesRepository({
        identitiesTableName: DYNAMODB_USER_IDENTITIES_TABLE,
        usersTableName: DYNAMODB_USERS_TABLE,
      });
    case 'postgres':
      return new PostgresUserIdentitiesRepository();
  }
}

function buildCognitoProvider(): CognitoAuthProvider {
  if (
    !COGNITO_USER_POOL_ID
    || !COGNITO_USER_POOL_CLIENT_ID
    || !COGNITO_USER_POOL_DOMAIN
    || !COGNITO_CALLBACK_URL
    || !COGNITO_LOGOUT_URL
  ) {
    throw new Error(
      'AUTH_PROVIDER=cognito requires COGNITO_USER_POOL_ID, COGNITO_USER_POOL_CLIENT_ID, '
        + 'COGNITO_USER_POOL_DOMAIN, COGNITO_CALLBACK_URL, COGNITO_LOGOUT_URL',
    );
  }
  return new CognitoAuthProvider({
    domain: COGNITO_USER_POOL_DOMAIN,
    userPoolId: COGNITO_USER_POOL_ID,
    clientId: COGNITO_USER_POOL_CLIENT_ID,
    clientSecret: null,
    redirectURI: COGNITO_CALLBACK_URL,
    logoutURI: COGNITO_LOGOUT_URL,
    region: regionFromPoolId(COGNITO_USER_POOL_ID),
  });
}

function regionFromPoolId(poolId: string): string {
  // Cognito pool IDs are `<region>_<id>`. https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pool-settings-attributes.html
  const idx = poolId.indexOf('_');
  if (idx < 1) {
    throw new Error(`Cannot derive AWS region from pool id "${poolId}"`);
  }
  return poolId.slice(0, idx);
}

export function __setAuthRegistry(opts: {
  authProvider?: AuthProvider;
  authService?: AuthService;
  userIdentities?: UserIdentitiesRepository;
}): void {
  authProviderSingleton = opts.authProvider ?? authProviderSingleton;
  authServiceSingleton = opts.authService ?? authServiceSingleton;
  userIdentitiesRepoSingleton = opts.userIdentities ?? userIdentitiesRepoSingleton;
}

export function __resetAuthRegistry(): void {
  authProviderSingleton = undefined;
  authServiceSingleton = undefined;
  userIdentitiesRepoSingleton = undefined;
}
