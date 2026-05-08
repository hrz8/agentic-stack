import type { Stage } from '../config.js';

import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

import { Stages } from '../config.js';

/**
 * Shared OAuth token cache for agents whose upstreams require
 * client_credentials. Decouples token lifetime from any single AgentCore
 * runtime instance: concurrent replicas share one token, rotations survive
 * container recycling.
 *
 * Schema (consumed by agent/src/domains/mab/auth/tokenStore.ts):
 *   PK:    tokenKey   (String)
 *   Attrs: token      (String)
 *          expiresAt  (Number, unix seconds — also the TTL attribute)
 *
 * The agent sets expiresAt ~60s before the real token expiry; DynamoDB TTL
 * then reaps the row on its next sweep, so stale entries clean themselves.
 */
export type OauthTokenTableProps = {
  stage: Stage;
  name: string;
};

export class OauthTokenTable extends Construct {
  readonly table: dynamodb.Table;

  constructor(scope: Construct, id: string, props: OauthTokenTableProps) {
    super(scope, id);

    const { stage, name } = props;

    this.table = new dynamodb.Table(this, 'Table', {
      tableName: `twai-${stage.toLowerCase()}-${name}`,
      partitionKey: {
        name: 'tokenKey',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expiresAt',
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: stage === Stages.Prod,
      },
      removalPolicy: stage === Stages.Prod
        ? RemovalPolicy.RETAIN
        : RemovalPolicy.DESTROY,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
    });

    new CfnOutput(this, 'TableName', {
      value: this.table.tableName,
      exportName: `${stage}-${name}-TableName`,
    });
  }
}
