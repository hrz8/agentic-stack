import type { Stage } from '../config.js';
import type { TenantConfig } from '../types/tenant.js';
import type { CognitoAuth } from './cognito.js';
import type { ThreadTable } from './thread-table.js';

import { CfnOutput, Duration, Fn, Stack } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

// Official AWS Lambda Web Adapter ARM64 layer — account 753240598075 is AWS-owned.
// Bump the version when a new release ships: https://github.com/awslabs/aws-lambda-web-adapter/releases
const LWA_LAYER_VERSION = 27;

export type ChatFunctionProps = {
  stage: Stage;
  tenants: TenantConfig[];
  cognitoAuth: CognitoAuth;
  threadTable: ThreadTable;
  enableFunctionUrl?: boolean;
  additionalAllowedOrigins?: string[];
};

// 'demo' + 'weather' -> 'DEMO_WEATHER'. Used as the env var prefix the backend
// reads (`DEMO_WEATHER_AGENT_ARN`); the backend builds the SigV4 endpoint from
// the ARN at runtime, so no AGENT_URL env is wired here.
function envPrefix(tenantSlug: string, agentSlug: string): string {
  return `${tenantSlug}_${agentSlug}`.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
}

export class ChatFunction extends Construct {
  readonly fn: lambda.Function;
  readonly functionUrl?: lambda.FunctionUrl;

  constructor(scope: Construct, id: string, props: ChatFunctionProps) {
    super(scope, id);

    const {
      stage,
      tenants,
      cognitoAuth,
      threadTable,
      enableFunctionUrl,
      additionalAllowedOrigins = [],
    } = props;

    const tenantAgents = tenants.flatMap(t =>
      t.agents.map(a => ({ tenantSlug: t.slug, agentSlug: a.agentSlug })),
    );

    // One <PREFIX>_AGENT_ARN per tenant agent, imported from the tenant stack.
    // The backend resolves the SigV4 endpoint from the ARN — no URL needed.
    const tenantAgentEnv: Record<string, string> = Object.fromEntries(
      tenantAgents.map(({ tenantSlug, agentSlug }) => [
        `${envPrefix(tenantSlug, agentSlug)}_AGENT_ARN`,
        Fn.importValue(`${stage}-${tenantSlug}-${agentSlug}-RuntimeArn`),
      ]),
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
        AWS_LWA_INVOKE_MODE: lambda.InvokeMode.RESPONSE_STREAM.toLowerCase(),
        RUN_IN_LAMBDA: 'true',
        NODE_ENV: 'production',
        // Decode minified stack traces against the bundled .map file.
        NODE_OPTIONS: '--enable-source-maps',
        // Cross-function environment variables:
        COGNITO_USER_POOL_ID: cognitoAuth.userPool.userPoolId,
        COGNITO_USER_POOL_CLIENT_ID: cognitoAuth.userPoolClient.userPoolClientId,
        COGNITO_IDENTITY_POOL_ID: cognitoAuth.identityPool.ref,
        THREAD_TABLE_NAME: threadTable.table.tableName,
        // Other environment variables (non-Cognito, non-Dynamo) can be added here as needed.
        // For secrets, use Secrets Manager and reference them via dynamic references.
        RUNNER_TYPE: 'dynamodb',
        // Selects which ActorResolver the backend wires up:
        //   - `header`  → reads X-Actor-Id (default, no auth required)
        //   - `jwt`     → decodes `sub` from Authorization: Bearer <jwt>
        //                 (any issuer — use when you have a JWT but no Cognito Identity Pool)
        //   - `cognito` → JWT sub → X-Identity-Id → GetId fallback
        // See docs/cognito-auth-plan.md.
        ACTOR_RESOLVER: 'header',
        // Per-tenant agent URL/ARN pairs imported from TwaiTenantStack outputs
        // (export name shape: `${stage}-${tenantSlug}-${agentSlug}-Runtime{Url,Arn}`).
        ...tenantAgentEnv,
      },
    });

    // InvokeAgentRuntime authorizes against both the runtime ARN and the
    // runtime-endpoint ARN; granting only one half fails AccessDenied.
    if (tenantAgents.length > 0) {
      this.fn.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['bedrock-agentcore:InvokeAgentRuntime'],
          resources: tenantAgents.flatMap(({ tenantSlug, agentSlug }) => {
            const runtimeArn = Fn.importValue(`${stage}-${tenantSlug}-${agentSlug}-RuntimeArn`);
            return [runtimeArn, Fn.join('', [runtimeArn, '/runtime-endpoint/*'])];
          }),
        }),
      );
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
