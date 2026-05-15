import { DB_DIALECT, DYNAMODB_DEMO_TABLE } from './config';
import type { CounterRepository } from './repositories/counter-repository';
import { DynamoCounterRepository } from './repositories/dynamo-counter-repository';

let counterRepoSingleton: CounterRepository | undefined;

export function getCounterRepository(): CounterRepository {
  if (counterRepoSingleton) {
    return counterRepoSingleton;
  }

  switch (DB_DIALECT) {
    case 'dynamodb': {
      counterRepoSingleton = new DynamoCounterRepository({ tableName: DYNAMODB_DEMO_TABLE });
      return counterRepoSingleton;
    }
    default:
      throw new Error(`Unknown DB_DIALECT: ${DB_DIALECT satisfies never}`);
  }
}
