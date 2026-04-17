import { describe, expect, it, vi } from 'vitest';

import { DynamoDbRunner } from '../dynamodb.js';
import { createRunner } from '../factory.js';
import { SqliteRunner } from '../sqlite.js';

// ---------------------------------------------------------------------------
// Mocks — hoisted so they're available to vi.mock factories
// ---------------------------------------------------------------------------

vi.mock('@copilotkit/runtime/v2', () => ({
  AgentRunner: class AgentRunner {},
  finalizeRunEvents: vi.fn(() => []),
}));

vi.mock('@ag-ui/client', () => ({
  compactEvents: vi.fn((e: any[]) => e),
  EventType: { RUN_STARTED: 'RUN_STARTED' },
}));

// Mock better-sqlite3 so SqliteRunner can be instantiated without a real DB
vi.mock('better-sqlite3', () => ({
  default: class MockDatabase {
    exec() {}
    prepare() {
      return { run: vi.fn(), get: vi.fn(), all: vi.fn(() => []) };
    }

    close() {}
  },
}));

// Mock AWS SDK so DynamoDbRunner can be instantiated
vi.mock('@aws-sdk/client-dynamodb', () => ({
  DynamoDBClient: class {
    constructor(_opts: any) {}
  },
}));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: { from: () => ({ send: vi.fn() }) },
  PutCommand: class {
    constructor(public input: unknown) {}
  },
  QueryCommand: class {
    constructor(public input: unknown) {}
  },
}));

// Mutable config state — getters allow vi.mock factory (hoisted) to read them
const mockConfig = {
  RUNNER_TYPE: 'sqlite' as 'sqlite' | 'dynamodb',
  AWS_REGION: 'us-east-1',
  THREAD_TABLE_NAME: 'test-table',
  SQLITE_DB_PATH: ':memory:',
};

vi.mock('../../config.js', () => ({
  get RUNNER_TYPE() {
    return mockConfig.RUNNER_TYPE;
  },
  get AWS_REGION() {
    return mockConfig.AWS_REGION;
  },
  get THREAD_TABLE_NAME() {
    return mockConfig.THREAD_TABLE_NAME;
  },
  get SQLITE_DB_PATH() {
    return mockConfig.SQLITE_DB_PATH;
  },
}));

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('createRunner', () => {
  it('should create a SqliteRunner when RUNNER_TYPE is "sqlite"', () => {
    mockConfig.RUNNER_TYPE = 'sqlite';
    const runner = createRunner();
    expect(runner).toBeInstanceOf(SqliteRunner);
  });

  it('should create a DynamoDbRunner when RUNNER_TYPE is "dynamodb"', () => {
    mockConfig.RUNNER_TYPE = 'dynamodb';
    const runner = createRunner();
    expect(runner).toBeInstanceOf(DynamoDbRunner);
  });

  it('should default to SqliteRunner for any non-dynamodb value', () => {
    mockConfig.RUNNER_TYPE = 'sqlite';
    const runner = createRunner();
    expect(runner).toBeInstanceOf(SqliteRunner);
  });
});
