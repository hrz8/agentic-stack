import { DB_DIALECT, DYNAMODB_AGENTS_TABLE } from '#/server/_lib/config';

import { DynamoAgentsRepository } from './dynamo-repository';
import { PostgresAgentsRepository } from './postgres-repository';
import type { AgentsRepository } from './repository';

let agentsRepoSingleton: AgentsRepository | undefined;

export function getAgentsRepository(): AgentsRepository {
  if (agentsRepoSingleton) {
    return agentsRepoSingleton;
  }
  agentsRepoSingleton = buildAgentsRepository();
  return agentsRepoSingleton;
}

function buildAgentsRepository(): AgentsRepository {
  switch (DB_DIALECT) {
    case 'dynamodb':
      if (!DYNAMODB_AGENTS_TABLE) {
        throw new Error('DB_DIALECT=dynamodb requires DYNAMODB_AGENTS_TABLE');
      }
      return new DynamoAgentsRepository({ tableName: DYNAMODB_AGENTS_TABLE });
    case 'postgres':
      return new PostgresAgentsRepository();
  }
}

export function __setAgentsRepository(repo: AgentsRepository | undefined): void {
  agentsRepoSingleton = repo;
}
