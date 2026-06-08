import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import type { Stage } from './config.js';
import type { TenantConfig } from './types/tenant.js';

import { Stack } from 'aws-cdk-lib';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

import { Stages, WEBCONSOLE_ORIGINS } from './config.js';
import { ChatFunction } from './constructs/chat-function.js';
import { ChatUserPool } from './constructs/chat-user-pool.js';
import { FrontendDistribution } from './constructs/frontend-distribution.js';
import { ThreadTable } from './constructs/thread-table.js';
import { WebconsoleDistribution } from './constructs/webconsole-distribution.js';
import { WebconsoleFunction } from './constructs/webconsole-function.js';
import { WebconsoleTables } from './constructs/webconsole-tables.js';
import { WebconsoleUserPool } from './constructs/webconsole-user-pool.js';
import { WebsiteDistribution } from './constructs/website-distribution.js';

const STACK_NAME = 'TwaiStack';

export type TwaiStackProps = StackProps & {
  readonly stage: Stage;
  readonly tenants: TenantConfig[];
};

export class TwaiStack extends Stack {
  constructor(scope: Construct, props: TwaiStackProps) {
    super(scope, STACK_NAME, props);

    const { stage, tenants } = props;

    const auth = new ChatUserPool(this, 'Auth', { stage });
    const threadTable = new ThreadTable(this, 'ThreadTable', { stage });

    // Basic-auth credentials are dynamic refs from Secrets Manager so the
    // CloudFront Function can inject them via Fn::Sub at deploy time.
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

    new ChatFunction(this, 'ChatFunction', {
      stage,
      tenants,
      cognitoAuth: auth,
      threadTable,
      enableFunctionUrl: stage === Stages.Dev,
      additionalAllowedOrigins: frontend ? [frontend.url] : [],
    });

    const webconsoleTables = new WebconsoleTables(this, 'WebconsoleTables', { stage });

    const webconsoleEnvSecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      'WebconsoleEnvSecret',
      `/agent/${stage.toLowerCase()}/webconsole/env`,
    );

    const webconsoleFn = new WebconsoleFunction(this, 'WebconsoleFunction', {
      stage,
      tables: webconsoleTables,
      tenants,
      sessionCookieSecret: webconsoleEnvSecret
        .secretValueFromJson('SESSION_COOKIE_SECRET')
        .unsafeUnwrap(),
    });
    new WebconsoleDistribution(this, 'WebconsoleDistribution', {
      stage,
      functionUrl: webconsoleFn.functionUrl,
    });

    new WebsiteDistribution(this, 'Website', { stage });

    // Pool origins are literal strings (not refs to the distribution) to
    // avoid Function→Distribution→FunctionUrl→Function cycle.
    const { lambda: lambdaOrigin, additionalPoolOrigins } = WEBCONSOLE_ORIGINS[stage];
    const poolOrigins = [lambdaOrigin, ...additionalPoolOrigins];

    const webconsoleUserPool = new WebconsoleUserPool(this, 'WebconsoleUserPool', {
      stage,
      callbackUrls: poolOrigins.map(o => `${o}/auth/callback`),
      logoutUrls: poolOrigins.map(o => `${o}/`),
    });

    webconsoleFn.bindUserPool(
      webconsoleUserPool,
      `${lambdaOrigin}/auth/callback`,
      `${lambdaOrigin}/`,
    );
  }
}
