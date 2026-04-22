import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import type { Stage } from './config';

import { ProtocolType } from '@aws-cdk/aws-bedrock-agentcore-alpha';
import { Stack } from 'aws-cdk-lib';

import { Stages } from './config';

import { AgentCoreMemory } from './constructs/agentcore-memory';
import { AgentCoreRuntime } from './constructs/agentcore-runtime';
import { ChatFunction } from './constructs/chat-function';
import { CognitoAuth } from './constructs/cognito';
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

    // Cognito — user identity (authenticated + anonymous guest)
    const auth = new CognitoAuth(this, 'Auth', { stage });

    // AgentCore Memory — STM + LTM for conversation persistence
    // KMS encryption is Prod-only; Dev uses AWS-managed encryption
    const memory = new AgentCoreMemory(this, 'WeatherAgentMemory', {
      memoryName: 'weatherAgentMemory',
      stage,
      description: 'Memory for weather agent — conversation context and long-term recall',
      kmsKey: createMemoryEncryptionKey(this, stage),
    });

    // AgentCore Runtime — runs the agent in a microVM
    const runtime = new AgentCoreRuntime(this, 'WeatherAgentRuntime', {
      agentName: 'weatherAgent',
      dockerAssetPath: '../',
      dockerfile: 'docker/weatherAgent.Dockerfile',
      protocol: ProtocolType.HTTP,
      stage,
      description: 'Weather forecast agent with location + forecast tools',
      environmentVariables: {
        AGENT_MODE: 'agui',
        // OTEL tracing — no OTEL_EXPORTER_OTLP_ENDPOINT set, so setupTracer()
        // falls back to console exporter → traces print to stdout → CloudWatch Logs.
        // TODO: when AgentCore adds ADOT sidecar support or when using an external
        // collector (e.g., Langfuse), set OTEL_EXPORTER_OTLP_ENDPOINT here.
        OTEL_SERVICE_NAME: 'weatherAgent',
      },
      memory,
    });

    // DynamoDB table for CopilotKit thread/run persistence
    const threadTable = new ThreadTable(this, 'ThreadTable', { stage });

    // Chat Lambda — backend proxy that invokes AgentCore Runtime
    new ChatFunction(this, 'ChatFunction', {
      stage,
      agentCoreRuntime: runtime,
      cognitoAuth: auth,
      threadTable,
      enableFunctionUrl: stage === Stages.Dev,
    });
  }
}
