import type { Stage } from '../config';
import type { AgentCoreRuntime } from './agentcore-runtime';
import type { CognitoAuth } from './cognito';
import type { ThreadTable } from './thread-table';

import { CfnOutput, Duration } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export type ChatFunctionProps = {
  stage: Stage;
  agentCoreRuntime: AgentCoreRuntime;
  cognitoAuth: CognitoAuth;
  threadTable: ThreadTable;
  enableFunctionUrl?: boolean;
};

export class ChatFunction extends Construct {
  readonly fn: lambda.Function;
  readonly functionUrl?: lambda.FunctionUrl;

  constructor(scope: Construct, id: string, props: ChatFunctionProps) {
    super(scope, id);

    const { stage, agentCoreRuntime, cognitoAuth, threadTable, enableFunctionUrl } = props;

    this.fn = new lambda.Function(this, 'Function', {
      functionName: `twai-chat-${stage.toLowerCase()}`,
      // TODO: replace with actual backend code bundled as a Lambda deployment package.
      // For now, this is a placeholder that demonstrates:
      // - required environment variables
      // - IAM permissions for AgentCore Runtime invocation
      // - IAM permissions for Cognito Identity Pool (anonymous identity)
      // - how to resolve actorId from anonymous or authenticated users
      //
      // ----------------------------------------------------------------
      // Setup: export CDK outputs after deploy
      //
      //   export FUNCTION_URL=<Dev-ChatFunctionUrl output>
      //   export USER_POOL_ID=<Dev-UserPoolId output>
      //   export CLIENT_ID=<Dev-UserPoolClientId output>
      //
      // ----------------------------------------------------------------
      // Cognito user setup (one-time, via AWS CLI):
      //
      //   # 1. Create a test user
      //   aws cognito-idp sign-up \
      //     --client-id $CLIENT_ID \
      //     --username testuser@example.com \
      //     --password 'TestPass1234'
      //
      //   # 2. Confirm the user (skip email verification)
      //   aws cognito-idp admin-confirm-sign-up \
      //     --user-pool-id $USER_POOL_ID \
      //     --username testuser@example.com
      //
      //   # 3. Sign in and get tokens
      //   aws cognito-idp initiate-auth \
      //     --client-id $CLIENT_ID \
      //     --auth-flow USER_PASSWORD_AUTH \
      //     --auth-parameters USERNAME=testuser@example.com,PASSWORD='TestPass1234'
      //   # → AuthenticationResult.IdToken is the JWT to use as Bearer token
      //   # → The "sub" claim inside the JWT is the stable actorId
      //
      //   # 4. Quick way to extract the token:
      //   export TOKEN=$(aws cognito-idp initiate-auth \
      //     --client-id $CLIENT_ID \
      //     --auth-flow USER_PASSWORD_AUTH \
      //     --auth-parameters USERNAME=testuser@example.com,PASSWORD='TestPass1234' \
      //     --query 'AuthenticationResult.IdToken' --output text)
      //
      // ----------------------------------------------------------------
      // curl examples:
      //
      // 1. New anonymous visitor (no identity yet):
      //    curl -X POST $FUNCTION_URL \
      //      -H "Content-Type: application/json" \
      //      -d '{"threadId": "thread-abc", "prompt": "hello"}'
      //    # → Response header X-Identity-Id: us-east-1:xxx — save for next calls
      //
      // 2. Returning anonymous visitor (has identity from previous call):
      //    curl -X POST $FUNCTION_URL \
      //      -H "Content-Type: application/json" \
      //      -H "X-Identity-Id: us-east-1:xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" \
      //      -d '{"threadId": "thread-abc", "prompt": "hello again"}'
      //
      // 3. Authenticated user (Cognito JWT from step 4 above):
      //    curl -X POST $FUNCTION_URL \
      //      -H "Content-Type: application/json" \
      //      -H "Authorization: Bearer $TOKEN" \
      //      -d '{"threadId": "thread-abc", "prompt": "hello"}'
      //    # → actorId is extracted from JWT sub claim
      // ----------------------------------------------------------------
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      handler: 'index.handler',
      code: lambda.Code.fromInline(`
        const { CognitoIdentityClient, GetIdCommand } = require('@aws-sdk/client-cognito-identity');

        const cognitoIdentity = new CognitoIdentityClient({});

        exports.handler = async (event) => {
          const headers = event.headers || {};
          const body = JSON.parse(event.body || '{}');

          // ----------------------------------------------------------------
          // Step 1: Resolve actorId (user identity)
          // ----------------------------------------------------------------
          // Priority:
          //   1. Authenticated user — decode Cognito JWT, extract "sub" claim
          //   2. Returning anonymous — client sends X-Identity-Id from previous visit
          //   3. New anonymous — generate a fresh identityId via Cognito Identity Pool
          // ----------------------------------------------------------------

          let actorId;
          let identityId = headers['x-identity-id'];
          let isNewIdentity = false;

          // Authenticated user — extract sub from Cognito JWT
          const authHeader = headers.authorization || headers.Authorization;
          if (authHeader && authHeader.startsWith('Bearer ')) {
            try {
              const token = authHeader.replace('Bearer ', '');
              const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
              actorId = payload.sub;
            } catch (e) {
              // Invalid token — fall through to anonymous flow
            }
          }

          if (!actorId && !identityId) {
            // New anonymous visitor — generate identity via Cognito Identity Pool
            const { IdentityId } = await cognitoIdentity.send(
              new GetIdCommand({ IdentityPoolId: process.env.COGNITO_IDENTITY_POOL_ID })
            );
            identityId = IdentityId;
            isNewIdentity = true;
          }

          actorId = actorId || identityId;

          // ----------------------------------------------------------------
          // Step 2: Resolve threadId (conversation thread)
          // ----------------------------------------------------------------
          const threadId = body.threadId || 'default';

          // ----------------------------------------------------------------
          // Step 3: Invoke AgentCore Runtime (placeholder)
          // ----------------------------------------------------------------
          // In the real implementation, forward the AG-UI request to AgentCore
          // with threadId mapped to runtimeSessionId header:
          //
          //   const runtimeArn = process.env.AGENTCORE_RUNTIME_ARN;
          //   const encodedArn = encodeURIComponent(runtimeArn);
          //   const region = process.env.AWS_REGION;
          //   const url = \`https://bedrock-agentcore.\${region}.amazonaws.com/runtimes/\${encodedArn}/invocations?qualifier=DEFAULT\`;
          //
          //   const response = await fetch(url, {
          //     method: 'POST',
          //     headers: {
          //       'Content-Type': 'application/json',
          //       'X-Amzn-Bedrock-AgentCore-Runtime-Session-Id': threadId,
          //       // SigV4 signing handled by AWS SDK
          //     },
          //     body: JSON.stringify({
          //       ...body,
          //       forwardedProps: { ...body.forwardedProps, actorId },
          //     }),
          //   });

          return {
            statusCode: 200,
            headers: {
              'Content-Type': 'application/json',
              // Return identityId so frontend can persist it (localStorage)
              // and send it back as X-Identity-Id on subsequent requests
              'X-Identity-Id': identityId || '',
            },
            body: JSON.stringify({
              message: 'Chat function placeholder',
              threadId,
              actorId,
              identityId,
              isNewIdentity,
            }),
          };
        };
      `),
      environment: {
        AGENTCORE_RUNTIME_ARN: agentCoreRuntime.runtime.agentRuntimeArn,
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
      timeout: Duration.seconds(30),
      memorySize: 256,
    });

    // Grant permission to invoke AgentCore Runtime
    agentCoreRuntime.runtime.grantInvoke(this.fn);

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

    // Function URL — direct HTTPS endpoint without API Gateway
    if (enableFunctionUrl) {
      this.functionUrl = this.fn.addFunctionUrl({
        authType: lambda.FunctionUrlAuthType.NONE,
        cors: {
          allowedOrigins: ['*'],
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
