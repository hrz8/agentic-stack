import { DB_DIALECT, DYNAMODB_TENANTS_TABLE } from '#/server/_lib/config';

import { DynamoTenantsRepository } from './dynamo-repository';
import { PostgresTenantsRepository } from './postgres-repository';
import type { TenantsRepository } from './repository';

let tenantsRepoSingleton: TenantsRepository | undefined;

export function getTenantsRepository(): TenantsRepository {
  if (tenantsRepoSingleton) {
    return tenantsRepoSingleton;
  }
  tenantsRepoSingleton = buildTenantsRepository();
  return tenantsRepoSingleton;
}

function buildTenantsRepository(): TenantsRepository {
  switch (DB_DIALECT) {
    case 'dynamodb':
      if (!DYNAMODB_TENANTS_TABLE) {
        throw new Error('DB_DIALECT=dynamodb requires DYNAMODB_TENANTS_TABLE');
      }
      return new DynamoTenantsRepository({ tableName: DYNAMODB_TENANTS_TABLE });
    case 'postgres':
      return new PostgresTenantsRepository();
  }
}

export function __setTenantsRepository(repo: TenantsRepository | undefined): void {
  tenantsRepoSingleton = repo;
}
