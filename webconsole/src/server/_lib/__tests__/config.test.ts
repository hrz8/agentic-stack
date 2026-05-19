import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const REQUIRED_KEYS = [
  'AUTH_PROVIDER',
  'COGNITO_USER_POOL_ID',
  'COGNITO_USER_POOL_CLIENT_ID',
  'COGNITO_USER_POOL_DOMAIN',
  'COGNITO_CALLBACK_URL',
  'COGNITO_LOGOUT_URL',
  'SESSION_COOKIE_SECRET',
  'DB_DIALECT',
  'DYNAMODB_USERS_TABLE',
  'DYNAMODB_USER_IDENTITIES_TABLE',
  'DYNAMODB_TENANTS_TABLE',
  'DYNAMODB_AGENTS_TABLE',
  'DYNAMODB_DEMO_TABLE',
  'NODE_ENV',
] as const;

let originalEnv: NodeJS.ProcessEnv;

beforeEach(() => {
  originalEnv = process.env;
  process.env = {};
  vi.resetModules();
});

afterEach(() => {
  process.env = originalEnv;
});

describe('config', () => {
  it('parses a minimal dev env (only DYNAMODB_DEMO_TABLE required)', async () => {
    process.env.DYNAMODB_DEMO_TABLE = 'demo';
    const config = await import('../config');
    expect(config.DB_DIALECT).toBe('dynamodb');
    expect(config.AUTH_PROVIDER).toBe('cognito');
    expect(config.DYNAMODB_DEMO_TABLE).toBe('demo');
    expect(config.NODE_ENV).toBe('development');
  });

  it('throws when DYNAMODB_DEMO_TABLE is missing', async () => {
    await expect(import('../config')).rejects.toThrow(/DYNAMODB_DEMO_TABLE/);
  });

  it('throws in production when Cognito keys are missing', async () => {
    process.env.NODE_ENV = 'production';
    process.env.DYNAMODB_DEMO_TABLE = 'demo';
    await expect(import('../config')).rejects.toThrow(/COGNITO_/);
  });

  it('accepts a fully-populated production env', async () => {
    process.env.NODE_ENV = 'production';
    process.env.AUTH_PROVIDER = 'cognito';
    process.env.COGNITO_USER_POOL_ID = 'us-east-1_abc';
    process.env.COGNITO_USER_POOL_CLIENT_ID = 'client';
    process.env.COGNITO_USER_POOL_DOMAIN = 'twai-ops';
    process.env.COGNITO_CALLBACK_URL = 'https://ops.example.com/auth/callback';
    process.env.COGNITO_LOGOUT_URL = 'https://ops.example.com/';
    process.env.SESSION_COOKIE_SECRET = 'a'.repeat(64);
    process.env.DYNAMODB_DEMO_TABLE = 'demo';
    const config = await import('../config');
    expect(config.COGNITO_USER_POOL_ID).toBe('us-east-1_abc');
    expect(config.SESSION_COOKIE_SECRET).toHaveLength(64);
  });

  it('exports every key declared in the schema', async () => {
    process.env.DYNAMODB_DEMO_TABLE = 'demo';
    const config = await import('../config');
    for (const key of REQUIRED_KEYS) {
      expect(config).toHaveProperty(key);
    }
  });
});
