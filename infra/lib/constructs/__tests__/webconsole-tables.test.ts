import { App, Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';

import { WebconsoleTables } from '../webconsole-tables.js';

const FIXED_ACCOUNT = '000000000000';
const FIXED_REGION = 'us-east-1';

function synth(stage: 'Dev' | 'Prod'): Template {
  const app = new App();
  const stack = new Stack(app, `TestStack${stage}`, {
    env: { account: FIXED_ACCOUNT, region: FIXED_REGION },
  });
  new WebconsoleTables(stack, 'Tables', { stage });
  return Template.fromStack(stack);
}

describe('webconsoleTables — synthesised template', () => {
  it('matches the locked snapshot (Dev)', () => {
    expect(synth('Dev').toJSON()).toMatchSnapshot();
  });

  it('matches the locked snapshot (Prod)', () => {
    expect(synth('Prod').toJSON()).toMatchSnapshot();
  });
});

describe('webconsoleTables — composition', () => {
  it('creates five DynamoDB tables (demo + four PRD-02 tables)', () => {
    synth('Dev').resourceCountIs('AWS::DynamoDB::Table', 5);
  });

  it('users table is keyed by userId and has the EmailIndex GSI', () => {
    synth('Dev').hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'twai-dev-webconsole-users',
      KeySchema: [{ AttributeName: 'userId', KeyType: 'HASH' }],
      GlobalSecondaryIndexes: Match.arrayWith([
        Match.objectLike({
          IndexName: 'EmailIndex',
          KeySchema: [{ AttributeName: 'email', KeyType: 'HASH' }],
          Projection: { ProjectionType: 'ALL' },
        }),
      ]),
    });
  });

  it('user-identities table has the ProviderExternalId GSI', () => {
    synth('Dev').hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'twai-dev-webconsole-user-identities',
      KeySchema: [
        { AttributeName: 'userId', KeyType: 'HASH' },
        { AttributeName: 'provider', KeyType: 'RANGE' },
      ],
      GlobalSecondaryIndexes: Match.arrayWith([
        Match.objectLike({
          IndexName: 'ProviderExternalId',
          KeySchema: [
            { AttributeName: 'provider', KeyType: 'HASH' },
            { AttributeName: 'externalId', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        }),
      ]),
    });
  });

  it('agents table has the TenantId GSI', () => {
    synth('Dev').hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'twai-dev-webconsole-agents',
      KeySchema: [{ AttributeName: 'agentId', KeyType: 'HASH' }],
      GlobalSecondaryIndexes: Match.arrayWith([
        Match.objectLike({
          IndexName: 'TenantId',
          KeySchema: [
            { AttributeName: 'tenantId', KeyType: 'HASH' },
            { AttributeName: 'agentId', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        }),
      ]),
    });
  });

  it('all tables use on-demand billing and AWS-managed encryption', () => {
    const t = synth('Dev');
    const tables = t.findResources('AWS::DynamoDB::Table');
    for (const table of Object.values(tables)) {
      expect(table.Properties.BillingMode).toBe('PAY_PER_REQUEST');
      expect(table.Properties.SSESpecification?.SSEEnabled ?? true).toBeTruthy();
    }
  });
});

describe('webconsoleTables — stage parameterisation', () => {
  it('dev: DESTROY removal, PITR disabled', () => {
    const tables = synth('Dev').findResources('AWS::DynamoDB::Table');
    for (const table of Object.values(tables)) {
      expect(table.DeletionPolicy).toBe('Delete');
      expect(table.Properties.PointInTimeRecoverySpecification?.PointInTimeRecoveryEnabled ?? false).toBe(false);
    }
  });

  it('prod: RETAIN removal, PITR enabled', () => {
    const tables = synth('Prod').findResources('AWS::DynamoDB::Table');
    for (const table of Object.values(tables)) {
      expect(table.DeletionPolicy).toBe('Retain');
      expect(table.Properties.PointInTimeRecoverySpecification.PointInTimeRecoveryEnabled).toBe(true);
    }
  });
});

describe('webconsoleTables — CFN outputs', () => {
  it('exports one name per table', () => {
    const exports = exportNames(synth('Dev'));
    expect(exports).toEqual(expect.arrayContaining([
      'Dev-WebconsoleDemoTableName',
      'Dev-WebconsoleUsersTableName',
      'Dev-WebconsoleUserIdentitiesTableName',
      'Dev-WebconsoleTenantsTableName',
      'Dev-WebconsoleAgentsTableName',
    ]));
  });
});

function exportNames(t: Template): string[] {
  const outputs = t.findOutputs('*') as Record<string, { Export?: { Name?: string } }>;
  return Object.values(outputs).map((o) => o.Export?.Name).filter((n): n is string => typeof n === 'string');
}
