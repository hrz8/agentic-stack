import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import type { Stage } from './config.js';
import type { TenantConfig } from './types/tenant.js';

import { Stack } from 'aws-cdk-lib';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

import { Stages } from './config.js';
import { ChatFunction } from './constructs/chat-function.js';
import { CognitoAuth } from './constructs/cognito.js';
import { FrontendDistribution } from './constructs/frontend-distribution.js';
import { ThreadTable } from './constructs/thread-table.js';

const STACK_NAME = 'TwaiStack';

export type TwaiStackProps = StackProps & {
  readonly stage: Stage;
  readonly tenants: TenantConfig[];
};

export class TwaiStack extends Stack {
  constructor(scope: Construct, props: TwaiStackProps) {
    super(scope, STACK_NAME, props);

    const { stage, tenants } = props;

    // Cognito — user identity (authenticated + anonymous guest)
    const auth = new CognitoAuth(this, 'Auth', { stage });

    // DynamoDB table for CopilotKit thread/run persistence
    const threadTable = new ThreadTable(this, 'ThreadTable', { stage });

    // S3 + CloudFront for the static frontend bundle. Created in Dev only —
    // Prod will get its own setup (custom domain, real auth) when needed.
    //
    // Basic-auth credentials live in Secrets Manager at
    // `/agent/<stage>/frontend/basicAuth`. We pass the dynamic-reference
    // strings to FrontendDistribution which uses Fn::Sub (the documented
    // exception that resolves dynamic refs in its variable map) to inject
    // them into the CloudFront Function source at deploy time.
    const frontend = stage === Stages.Dev
      ? (() => {
          const basicAuthSecret = secretsmanager.Secret.fromSecretNameV2(
            this,
            'FrontendBasicAuthSecret',
            `/agent/${stage.toLowerCase()}/frontend/basicAuth`,
          );
          return new FrontendDistribution(this, 'Frontend', {
            stage,
            basicAuthUsername: basicAuthSecret.secretValueFromJson('BASIC_AUTH_USERNAME').unsafeUnwrap(),
            basicAuthPassword: basicAuthSecret.secretValueFromJson('BASIC_AUTH_PASSWORD').unsafeUnwrap(),
          });
        })()
      : undefined;

    // Chat Lambda — backend proxy that invokes AgentCore Runtime.
    new ChatFunction(this, 'ChatFunction', {
      stage,
      tenants,
      cognitoAuth: auth,
      threadTable,
      enableFunctionUrl: stage === Stages.Dev,
      additionalAllowedOrigins: frontend ? [frontend.url] : [],
    });
  }
}
