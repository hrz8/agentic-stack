import type { Stage } from '../config';
import type { AgentCoreRuntime } from './agentcore-runtime';
import type { CognitoAuth } from './cognito';
import type { ThreadTable } from './thread-table';

import { CfnOutput, Duration, Stack } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

// Official AWS Lambda Web Adapter ARM64 layer — account 753240598075 is AWS-owned.
// Bump the version when a new release ships: https://github.com/awslabs/aws-lambda-web-adapter/releases
const LWA_LAYER_VERSION = 27;

export type ChatFunctionProps = {
  stage: Stage;
  agentRuntimes: AgentCoreRuntime[];
  cognitoAuth: CognitoAuth;
  threadTable: ThreadTable;
  enableFunctionUrl?: boolean;
  additionalAllowedOrigins?: string[];
};

// 'weatherAgent' -> 'WEATHER_AGENT_ARN'.
// 'mabbookingAgent' -> 'MABBOOKING_AGENT_ARN'.
function agentArnEnvKey(agentName: string): string {
  return `${agentName.replace(/([A-Z])/g, '_$1').toUpperCase()}_ARN`;
}

export class ChatFunction extends Construct {
  readonly fn: lambda.Function;
  readonly functionUrl?: lambda.FunctionUrl;

  constructor(scope: Construct, id: string, props: ChatFunctionProps) {
    super(scope, id);

    const {
      stage,
      agentRuntimes,
      cognitoAuth,
      threadTable,
      enableFunctionUrl,
      additionalAllowedOrigins = [],
    } = props;

    const agentArnEnv: Record<string, string> = Object.fromEntries(
      agentRuntimes.map(r => [agentArnEnvKey(r.agentName), r.runtime.agentRuntimeArn]),
    );

    const region = Stack.of(this).region;
    const lwaLayer = lambda.LayerVersion.fromLayerVersionArn(
      this,
      'LwaLayer',
      `arn:aws:lambda:${region}:753240598075:layer:LambdaAdapterLayerArm64:${LWA_LAYER_VERSION}`,
    );

    this.fn = new lambda.Function(this, 'Function', {
      functionName: `twai-chat-${stage.toLowerCase()}`,
      code: lambda.Code.fromAsset('../backend/lambda'),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      handler: 'run.sh',
      layers: [lwaLayer],
      memorySize: 512,
      timeout: Duration.seconds(120),
      environment: {
        // Lambda Web Adapter wiring
        AWS_LAMBDA_EXEC_WRAPPER: '/opt/bootstrap',
        AWS_LWA_PORT: '3000',
        // Stream response bytes from the app as Lambda produces them (SSE for
        // CopilotKit). Must pair with Function URL invokeMode RESPONSE_STREAM.
        AWS_LWA_INVOKE_MODE: 'response_stream',
        RUN_IN_LAMBDA: 'true',
        NODE_ENV: 'production',
        // Decode minified stack traces against the bundled .map file.
        NODE_OPTIONS: '--enable-source-maps',

        // Backend config (see backend/src/shared/config.ts) — one
        // <AGENTNAME>_ARN env var per registered agent runtime.
        ...agentArnEnv,
        COGNITO_USER_POOL_ID: cognitoAuth.userPool.userPoolId,
        COGNITO_USER_POOL_CLIENT_ID: cognitoAuth.userPoolClient.userPoolClientId,
        COGNITO_IDENTITY_POOL_ID: cognitoAuth.identityPool.ref,
        THREAD_TABLE_NAME: threadTable.table.tableName,
        RUNNER_TYPE: 'dynamodb',
        // Selects which ActorResolver the backend wires up:
        //   - `header`  → reads X-Actor-Id (default, no auth required)
        //   - `jwt`     → decodes `sub` from Authorization: Bearer <jwt>
        //                 (any issuer — use when you have a JWT but no Cognito Identity Pool)
        //   - `cognito` → JWT sub → X-Identity-Id → GetId fallback
        // See docs/cognito-auth-plan.md.
        ACTOR_RESOLVER: 'header',
      },
    });

    // Grant permission to invoke each AgentCore Runtime
    for (const r of agentRuntimes) {
      r.runtime.grantInvoke(this.fn);
    }

    // Grant permission to call Cognito Identity Pool (GetId for anonymous identity generation)
    this.fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'cognito-identity:GetId',
          'cognito-identity:GetOpenIdToken',
        ],
        resources: [
          `arn:aws:cognito-identity:*:*:identitypool/${cognitoAuth.identityPool.ref}`,
        ],
      }),
    );

    // Grant DynamoDB read/write for thread persistence
    threadTable.table.grantReadWriteData(this.fn);

    // Function URL — direct HTTPS endpoint without API Gateway.
    // CORS lives here (platform layer): OPTIONS preflight handled at the edge,
    // no Lambda invocation. Express cors() is gated on !RUN_IN_LAMBDA so only
    // one layer emits Access-Control-* headers; two layers produce duplicates.
    if (enableFunctionUrl) {
      this.functionUrl = this.fn.addFunctionUrl({
        authType: lambda.FunctionUrlAuthType.NONE,
        // Pair with AWS_LWA_INVOKE_MODE=response_stream so CopilotKit's SSE
        // events reach the browser as they're produced, not buffered until done.
        invokeMode: lambda.InvokeMode.RESPONSE_STREAM,
        cors: {
          allowedOrigins: ['http://localhost:3000', ...additionalAllowedOrigins],
          allowedHeaders: ['Content-Type', 'X-Actor-Id', 'X-Identity-Id', 'Authorization'],
          allowedMethods: [lambda.HttpMethod.POST],
          exposedHeaders: ['X-Identity-Id'],
        },
      });

      new CfnOutput(this, 'FunctionUrl', {
        value: this.functionUrl.url,
        exportName: `${stage}-ChatFunctionUrl`,
      });
    }

    new CfnOutput(this, 'FunctionArn', {
      value: this.fn.functionArn,
      exportName: `${stage}-ChatFunctionArn`,
    });

    new CfnOutput(this, 'FunctionName', {
      value: this.fn.functionName!,
      exportName: `${stage}-ChatFunctionName`,
    });
  }
}
