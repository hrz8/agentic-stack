import type { Stage } from '../config.js';

import { CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Construct } from 'constructs';

import { Stages } from '../config.js';

export type ThreadTableProps = {
  stage: Stage;
};

/**
 * DynamoDB table for CopilotKit thread/run persistence.
 *
 * Single-table design:
 *   PK: threadId (String)
 *   SK: "RUN#<runId>" or "STATE" (String)
 *
 * RUN items store compacted AG-UI events per run.
 * STATE items track active run status per thread.
 */
export class ThreadTable extends Construct {
  readonly table: dynamodb.Table;

  constructor(scope: Construct, id: string, props: ThreadTableProps) {
    super(scope, id);

    const { stage } = props;

    this.table = new dynamodb.Table(this, 'Table', {
      tableName: `twai-${stage.toLowerCase()}-threads`,
      partitionKey: {
        name: 'threadId',
        type: dynamodb.AttributeType.STRING,
      },
      sortKey: {
        name: 'SK',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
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
      exportName: `${stage}-ThreadTableName`,
    });

    new CfnOutput(this, 'TableArn', {
      value: this.table.tableArn,
      exportName: `${stage}-ThreadTableArn`,
    });
  }
}
