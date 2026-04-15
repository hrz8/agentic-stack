import type { AgentRunner } from '@copilotkit/runtime/v2';

import { AWS_REGION, RUNNER_TYPE, SQLITE_DB_PATH, THREAD_TABLE_NAME } from '../config.js';
import { DynamoDbRunner } from './dynamodb.js';
import { SqliteRunner } from './sqlite.js';

export function createRunner(): AgentRunner {
  if (RUNNER_TYPE === 'dynamodb') {
    console.info(`[runner] using DynamoDB (table: ${THREAD_TABLE_NAME})`);
    return new DynamoDbRunner({
      tableName: THREAD_TABLE_NAME!,
      region: AWS_REGION,
    });
  }

  console.info(`[runner] using SQLite (path: ${SQLITE_DB_PATH})`);
  return new SqliteRunner({ dbPath: SQLITE_DB_PATH });
}
