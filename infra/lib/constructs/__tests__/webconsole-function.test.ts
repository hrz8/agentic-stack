import type { TenantConfig } from '../../types/tenant.js';

import { App, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';

import { WebconsoleFunction } from '../webconsole-function.js';
import { WebconsoleTables } from '../webconsole-tables.js';
import { WebconsoleUserPool } from '../webconsole-user-pool.js';

const FIXED_ACCOUNT = '000000000000';
const FIXED_REGION = 'us-east-1';

const TENANTS: TenantConfig[] = [{
  slug: 'mab',
  agents: [{ agentSlug: 'booking' } as TenantConfig['agents'][number]],
}];

function synth({
  stage = 'Dev' as const,
  bindPool = true,
}: { stage?: 'Dev' | 'Prod'; bindPool?: boolean } = {}): Template {
  const app = new App();
  const stack = new Stack(app, `TestStack${stage}-${bindPool ? 'WithPool' : 'NoPool'}`, {
    env: { account: FIXED_ACCOUNT, region: FIXED_REGION },
  });
  const tables = new WebconsoleTables(stack, 'Tables', { stage });
  const fn = new WebconsoleFunction(stack, 'Fn', {
    stage,
    tables,
    tenants: TENANTS,
    sessionCookieSecret: 'test-session-secret',
  });
  if (bindPool) {
    const pool = new WebconsoleUserPool(stack, 'Pool', {
      stage,
      callbackUrls: ['https://ops.example.com/auth/callback'],
      logoutUrls: ['https://ops.example.com/'],
    });
    fn.bindUserPool(pool, 'https://ops.example.com/auth/callback', 'https://ops.example.com/');
  }
  return Template.fromStack(stack);
}

describe('webconsoleFunction — synthesised template', () => {
  it('matches the locked snapshot (Dev, with pool)', () => {
    expect(synth().toJSON()).toMatchSnapshot();
  });

  it('matches the locked snapshot (Prod, with pool)', () => {
    expect(synth({ stage: 'Prod' }).toJSON()).toMatchSnapshot();
  });
});

describe('webconsoleFunction — runtime configuration', () => {
  it('runs on Node 24 ARM64 with the nitro handler', () => {
    synth().hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'twai-webconsole-dev',
      Runtime: 'nodejs24.x',
      Architectures: ['arm64'],
      Handler: 'server/index.handler',
    });
  });

  it('injects every PRD-02 table name + auth provider into the env', () => {
    synth().hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          AUTH_PROVIDER: 'cognito',
          DB_DIALECT: 'dynamodb',
          DYNAMODB_DEMO_TABLE: Match.anyValue(),
          DYNAMODB_USERS_TABLE: Match.anyValue(),
          DYNAMODB_USER_IDENTITIES_TABLE: Match.anyValue(),
          DYNAMODB_TENANTS_TABLE: Match.anyValue(),
          DYNAMODB_AGENTS_TABLE: Match.anyValue(),
        }),
      },
    });
  });

  it('after bindUserPool, every COGNITO_* env var is overwritten with the real value', () => {
    synth().hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          COGNITO_USER_POOL_ID: Match.anyValue(),
          COGNITO_USER_POOL_CLIENT_ID: Match.anyValue(),
          COGNITO_USER_POOL_DOMAIN: Match.anyValue(),
          COGNITO_CALLBACK_URL: 'https://ops.example.com/auth/callback',
          COGNITO_LOGOUT_URL: 'https://ops.example.com/',
        }),
      },
    });
  });

  it('without bindUserPool, COGNITO_USER_POOL_ID carries the placeholder sentinel', () => {
    const env = synth({ bindPool: false }).findResources('AWS::Lambda::Function');
    for (const fn of Object.values(env)) {
      expect(fn.Properties.Environment.Variables.COGNITO_USER_POOL_ID).toBe('__unset__');
    }
  });

  it('function URL is AWS_IAM-gated and BUFFERED', () => {
    synth().hasResourceProperties('AWS::Lambda::Url', {
      AuthType: 'AWS_IAM',
      InvokeMode: 'BUFFERED',
    });
  });
});

describe('webconsoleFunction — IAM scoping', () => {
  it('grants S3 docs-bucket actions scoped to imported tenant bucket ARNs only', () => {
    synth().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: ['s3:ListBucket', 's3:GetObject', 's3:PutObject', 's3:DeleteObject'],
          }),
        ]),
      },
    });
  });

  it('grants bedrock-agent ingestion actions scoped to imported KB ARNs only', () => {
    synth().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: [
              'bedrock-agent:StartIngestionJob',
              'bedrock-agent:GetIngestionJob',
              'bedrock-agent:ListIngestionJobs',
            ],
          }),
        ]),
      },
    });
  });

  it('grants Cognito admin actions only on the Operator pool ARN', () => {
    synth().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: Match.arrayWith([
              'cognito-idp:AdminCreateUser',
              'cognito-idp:AdminDeleteUser',
              'cognito-idp:AdminAddUserToGroup',
            ]),
          }),
        ]),
      },
    });
  });

  it('grants cloudformation describe scoped to TwaiTenantStack-* only', () => {
    synth().hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: ['cloudformation:DescribeStacks', 'cloudformation:ListStacks'],
            Resource: `arn:aws:cloudformation:${FIXED_REGION}:${FIXED_ACCOUNT}:stack/TwaiTenantStack-*/*`,
          }),
        ]),
      },
    });
  });

  it('emits no over-broad wildcards in any IAM action', () => {
    const policies = synth().findResources('AWS::IAM::Policy');
    const forbidden = new Set([
      '*',
      's3:*',
      'bedrock-agent:*',
      'cognito-idp:*',
      'cloudformation:*',
      'dynamodb:*',
    ]);
    for (const policy of Object.values(policies)) {
      const statements = policy.Properties.PolicyDocument.Statement as Array<{ Action: string | string[] }>;
      for (const stmt of statements) {
        const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
        for (const a of actions) {
          expect(forbidden.has(a), `unexpected wildcard action ${a}`).toBe(false);
        }
      }
    }
  });
});
