import type { Stage } from '../config.js';

import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

import { Stages } from '../config.js';

export type WebconsoleTablesProps = {
  stage: Stage;
};

export class WebconsoleTables extends Construct {
  readonly demoTable: dynamodb.Table;
  readonly usersTable: dynamodb.Table;
  readonly userIdentitiesTable: dynamodb.Table;
  readonly tenantsTable: dynamodb.Table;
  readonly agentsTable: dynamodb.Table;

  constructor(scope: Construct, id: string, props: WebconsoleTablesProps) {
    super(scope, id);

    const { stage } = props;
    const isProd = stage === Stages.Prod;

    const baseProps = {
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: isProd },
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
    } as const;

    this.demoTable = new dynamodb.Table(this, 'DemoTable', {
      ...baseProps,
      tableName: `twai-${stage.toLowerCase()}-webconsole-demo`,
      partitionKey: { name: 'id', type: dynamodb.AttributeType.STRING },
    });

    this.usersTable = new dynamodb.Table(this, 'UsersTable', {
      ...baseProps,
      tableName: `twai-${stage.toLowerCase()}-webconsole-users`,
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
    });

    this.usersTable.addGlobalSecondaryIndex({
      indexName: 'EmailIndex',
      partitionKey: { name: 'email', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.userIdentitiesTable = new dynamodb.Table(this, 'UserIdentitiesTable', {
      ...baseProps,
      tableName: `twai-${stage.toLowerCase()}-webconsole-user-identities`,
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'provider', type: dynamodb.AttributeType.STRING },
    });

    this.userIdentitiesTable.addGlobalSecondaryIndex({
      indexName: 'ProviderExternalId',
      partitionKey: { name: 'provider', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'externalId', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.tenantsTable = new dynamodb.Table(this, 'TenantsTable', {
      ...baseProps,
      tableName: `twai-${stage.toLowerCase()}-webconsole-tenants`,
      partitionKey: { name: 'tenantId', type: dynamodb.AttributeType.STRING },
    });

    this.agentsTable = new dynamodb.Table(this, 'AgentsTable', {
      ...baseProps,
      tableName: `twai-${stage.toLowerCase()}-webconsole-agents`,
      partitionKey: { name: 'agentId', type: dynamodb.AttributeType.STRING },
    });

    this.agentsTable.addGlobalSecondaryIndex({
      indexName: 'TenantId',
      partitionKey: { name: 'tenantId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'agentId', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    for (const [output, table] of [
      ['DemoTableName', this.demoTable],
      ['UsersTableName', this.usersTable],
      ['UserIdentitiesTableName', this.userIdentitiesTable],
      ['TenantsTableName', this.tenantsTable],
      ['AgentsTableName', this.agentsTable],
    ] as const) {
      new CfnOutput(this, output, {
        value: table.tableName,
        exportName: `${stage}-Webconsole${output}`,
      });
    }
  }
}
