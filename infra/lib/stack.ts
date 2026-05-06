import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import type { Stage } from './config';

import { ProtocolType } from '@aws-cdk/aws-bedrock-agentcore-alpha';
import { Stack } from 'aws-cdk-lib';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';

import { AGENT_ENV, Stages } from './config';

import { AgentCoreMemory } from './constructs/agentcore-memory';
import { AgentCoreRuntime } from './constructs/agentcore-runtime';
import { ChatFunction } from './constructs/chat-function';
import { CognitoAuth } from './constructs/cognito';
import { FrontendDistribution } from './constructs/frontend-distribution';
import { OauthTokenTable } from './constructs/oauth-token-table';
import { ThreadTable } from './constructs/thread-table';
import { createMemoryEncryptionKey } from './kms';

const STACK_NAME = 'TwaiStack';

export type TwaiStackProps = StackProps & {
  stage: Stage;
};

export class TwaiStack extends Stack {
  constructor(scope: Construct, props: TwaiStackProps) {
    super(scope, STACK_NAME, props);

    const { stage } = props;
    const agentEnv = AGENT_ENV[stage];

    // Cognito — user identity (authenticated + anonymous guest)
    const auth = new CognitoAuth(this, 'Auth', { stage });

    // KMS encryption is Prod-only; Dev uses AWS-managed encryption.
    // Memory keys are shared across agents for simplicity — split if a
    // compliance boundary is introduced between them.
    const memoryKey = createMemoryEncryptionKey(this, stage);

    const mabOauthTokenTable = new OauthTokenTable(this, 'MabOauthTokenTable', {
      stage,
      name: 'mab-oauth-tokens',
    });

    const weatherMemory = new AgentCoreMemory(this, 'WeatherAgentMemory', {
      memoryName: 'weatherAgentMemory',
      stage,
      description: 'Memory for weather agent — conversation context and long-term recall',
      kmsKey: memoryKey,
    });

    const weatherRuntime = new AgentCoreRuntime(this, 'WeatherAgentRuntime', {
      agentName: 'weatherAgent',
      dockerAssetPath: '../',
      dockerfile: 'docker/weatherAgent.Dockerfile',
      protocol: ProtocolType.HTTP,
      stage,
      description: 'Weather forecast agent with location + forecast tools',
      environmentVariables: {
        ...agentEnv.weatherAgent.plaintext,
        INTERNAL_WEATHER_AGENT_URL: 'http://placeholder',
      },
      secrets: agentEnv.weatherAgent.secrets,
      memory: weatherMemory,
    });

    const mabMemory = new AgentCoreMemory(this, 'MabBookingAgentMemory', {
      memoryName: 'mabbookingAgentMemory',
      stage,
      description: 'Memory for MAB booking agent — conversation context and long-term recall',
      kmsKey: memoryKey,
    });

    const mabRuntime = new AgentCoreRuntime(this, 'MabBookingAgentRuntime', {
      agentName: 'mabbookingAgent',
      dockerAssetPath: '../',
      dockerfile: 'docker/mabbookingAgent.Dockerfile',
      protocol: ProtocolType.HTTP,
      stage,
      description: 'Malaysia Airlines Berhad booking + check-in agent',
      environmentVariables: {
        ...agentEnv.mabbookingAgent.plaintext,
        MAB_TOKEN_STORE: 'dynamodb',
        MAB_OAUTH_TOKEN_TABLE: mabOauthTokenTable.table.tableName,
        MAB_BOOKING_AGENT_URL: 'http://placeholder',
      },
      secrets: agentEnv.mabbookingAgent.secrets,
      memory: mabMemory,
    });
    mabOauthTokenTable.table.grantReadWriteData(mabRuntime.runtime);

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

    // Chat Lambda — backend proxy that invokes AgentCore Runtime
    new ChatFunction(this, 'ChatFunction', {
      stage,
      agentRuntimes: [weatherRuntime, mabRuntime],
      cognitoAuth: auth,
      threadTable,
      enableFunctionUrl: stage === Stages.Dev,
      additionalAllowedOrigins: frontend ? [frontend.url] : [],
    });
  }
}
