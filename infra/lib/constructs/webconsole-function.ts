import type { Stage } from '../config.js';
import type { WebconsoleTables } from './webconsole-tables.js';

import { CfnOutput, Duration } from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export type WebconsoleFunctionProps = {
  stage: Stage;
  tables: WebconsoleTables;
};

export class WebconsoleFunction extends Construct {
  readonly fn: lambda.Function;
  readonly functionUrl: lambda.FunctionUrl;

  constructor(scope: Construct, id: string, props: WebconsoleFunctionProps) {
    super(scope, id);

    const { stage, tables } = props;

    this.fn = new lambda.Function(this, 'Function', {
      functionName: `twai-webconsole-${stage.toLowerCase()}`,
      // The build artifact must exist before `cdk deploy`. Run
      // `cd webconsole && npm run build:lambda` first.
      code: lambda.Code.fromAsset('../webconsole/.output'),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      handler: 'server/index.handler',
      memorySize: 1024,
      timeout: Duration.seconds(30),
      environment: {
        NODE_ENV: 'production',
        NODE_OPTIONS: '--enable-source-maps',
        // Repository-pattern switch (per feedback_db_repository_swappable.md).
        // Today only `dynamodb` is wired; `postgres` arrives in Epic 7+.
        DB_DIALECT: 'dynamodb',
        DB_DYNAMODB_DEMO_TABLE: tables.demoTable.tableName,
      },
    });

    tables.demoTable.grantReadWriteData(this.fn);

    this.functionUrl = this.fn.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.AWS_IAM,
      invokeMode: lambda.InvokeMode.BUFFERED,
    });

    new CfnOutput(this, 'FunctionUrl', {
      value: this.functionUrl.url,
      description: 'Internal origin URL for CloudFront. Direct access returns 403.',
      exportName: `${stage}-WebconsoleFunctionUrl`,
    });

    new CfnOutput(this, 'FunctionArn', {
      value: this.fn.functionArn,
      exportName: `${stage}-WebconsoleFunctionArn`,
    });

    new CfnOutput(this, 'FunctionName', {
      value: this.fn.functionName!,
      exportName: `${stage}-WebconsoleFunctionName`,
    });
  }
}
