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

  constructor(scope: Construct, id: string, props: WebconsoleTablesProps) {
    super(scope, id);

    const { stage } = props;
    const isProd = stage === Stages.Prod;

    this.demoTable = new dynamodb.Table(this, 'DemoTable', {
      tableName: `twai-${stage.toLowerCase()}-webconsole-demo`,
      partitionKey: {
        name: 'id',
        type: dynamodb.AttributeType.STRING,
      },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: isProd,
      },
      removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
    });

    new CfnOutput(this, 'DemoTableName', {
      value: this.demoTable.tableName,
      exportName: `${stage}-WebconsoleDemoTableName`,
    });
  }
}
