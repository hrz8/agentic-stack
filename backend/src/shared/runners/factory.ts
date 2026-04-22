import type { AgentRunner } from '@copilotkit/runtime/v2';

import { AWS_REGION, RUN_IN_LAMBDA, RUNNER_TYPE, SQLITE_DB_PATH, THREAD_TABLE_NAME } from '../config.js';
import { DynamoDbRunner } from './dynamodb.js';

export async function createRunner(): Promise<AgentRunner> {
  if (RUN_IN_LAMBDA || RUNNER_TYPE === 'dynamodb') {
    console.info(`[runner] using DynamoDB (table: ${THREAD_TABLE_NAME})`);
    return new DynamoDbRunner({
      tableName: THREAD_TABLE_NAME!,
      region: AWS_REGION,
    });
  }

  // Dynamic import keeps better-sqlite3 (native addon) off the Lambda hot path.
  // Paired with esbuild's --external:better-sqlite3 so the require is emitted
  // literally; it only resolves when this branch actually runs.
  const { SqliteRunner } = await import('./sqlite.js');
  console.info(`[runner] using SQLite (path: ${SQLITE_DB_PATH})`);
  return new SqliteRunner({ dbPath: SQLITE_DB_PATH });
}
