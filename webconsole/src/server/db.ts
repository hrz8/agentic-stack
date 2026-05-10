import type { CounterRepository } from './repositories/counter-repository';
import { DynamoCounterRepository } from './repositories/dynamo-counter-repository';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

let counterRepoSingleton: CounterRepository | undefined;

export function getCounterRepository(): CounterRepository {
  if (counterRepoSingleton) {
    return counterRepoSingleton;
  }

  const backend = process.env.DB_DIALECT ?? 'dynamodb';
  switch (backend) {
    case 'dynamodb': {
      const tableName = requireEnv('DB_DYNAMODB_DEMO_TABLE');
      counterRepoSingleton = new DynamoCounterRepository({ tableName });
      return counterRepoSingleton;
    }
    default:
      throw new Error(`Unknown DB_DIALECT: ${backend}`);
  }
}
