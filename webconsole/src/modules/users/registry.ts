import { DB_DIALECT, DYNAMODB_USERS_TABLE } from '#/server/_lib/config';

import { DynamoUsersRepository } from './dynamo-repository';
import { PostgresUsersRepository } from './postgres-repository';
import type { UsersRepository } from './repository';

let usersRepoSingleton: UsersRepository | undefined;

export function getUsersRepository(): UsersRepository {
  if (usersRepoSingleton) {
    return usersRepoSingleton;
  }
  usersRepoSingleton = buildUsersRepository();
  return usersRepoSingleton;
}

function buildUsersRepository(): UsersRepository {
  switch (DB_DIALECT) {
    case 'dynamodb':
      if (!DYNAMODB_USERS_TABLE) {
        throw new Error('DB_DIALECT=dynamodb requires DYNAMODB_USERS_TABLE');
      }
      return new DynamoUsersRepository({ tableName: DYNAMODB_USERS_TABLE });
    case 'postgres':
      return new PostgresUsersRepository();
  }
}

export function __setUsersRepository(repo: UsersRepository | undefined): void {
  usersRepoSingleton = repo;
}
