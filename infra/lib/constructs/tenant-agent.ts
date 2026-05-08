import type * as agentcore from '@aws-cdk/aws-bedrock-agentcore-alpha';
import type * as kms from 'aws-cdk-lib/aws-kms';

import type { Stage } from '../config.js';
import type { AgentCoreRuntimeProps } from './agentcore-runtime.js';
import type { BedrockKnowledgeBaseConstructProps } from './bedrock-kb.js';

import { CfnOutput, Stack } from 'aws-cdk-lib';
import { Construct } from 'constructs';

import { pascal } from '../helpers/pascal.js';
import { AgentCoreMemory } from './agentcore-memory.js';
import { AgentCoreRuntime } from './agentcore-runtime.js';
import { BedrockKnowledgeBaseConstruct } from './bedrock-kb.js';

export type TenantAgentConstructProps = {
  readonly tenantSlug: string;
  readonly agentSlug: string;
  readonly stage: Stage;
  readonly dockerAssetPath: string;
  readonly dockerfile: string;
  readonly protocol: agentcore.ProtocolType;
  readonly memoryKey?: kms.IKey;
  readonly kbProps?: Partial<BedrockKnowledgeBaseConstructProps>;
  readonly runtimeProps?: Partial<Omit<AgentCoreRuntimeProps, 'agentName' | 'dockerAssetPath' | 'dockerfile' | 'stage' | 'protocol' | 'memory' | 'kbId' | 'kbArn'>>;
};

export class TenantAgentConstruct extends Construct {
  readonly runtime: AgentCoreRuntime;
  readonly kb: BedrockKnowledgeBaseConstruct;
  readonly memory: AgentCoreMemory;

  constructor(scope: Construct, id: string, props: TenantAgentConstructProps) {
    super(scope, id);

    const { tenantSlug, agentSlug, stage, dockerAssetPath, dockerfile, protocol, memoryKey, kbProps, runtimeProps } = props;

    const kb = new BedrockKnowledgeBaseConstruct(this, 'KnowledgeBase', {
      tenantSlug,
      agentSlug,
      stage,
      ...kbProps,
    });

    const memory = new AgentCoreMemory(this, 'Memory', {
      memoryName: `${tenantSlug}_${agentSlug}_memory`,
      stage,
      description: `Memory for ${tenantSlug}/${agentSlug} — conversation context and long-term recall`,
      kmsKey: memoryKey,
    });

    const runtime = new AgentCoreRuntime(this, 'Runtime', {
      agentName: `${tenantSlug.toUpperCase()}_${agentSlug.toUpperCase()}`,
      dockerAssetPath,
      dockerfile,
      protocol,
      stage,
      memory,
      kbId: kb.kbId,
      kbArn: kb.kbArn,
      ...runtimeProps,
    });

    this.kb = kb;
    this.memory = memory;
    this.runtime = runtime;

    const exportPrefix = `${stage}-${tenantSlug}-${agentSlug}`;
    const stack = Stack.of(this);

    new CfnOutput(stack, `${pascal(tenantSlug)}${pascal(agentSlug)}RuntimeArn`, {
      value: this.runtime.runtimeArn,
      description: `AgentCore Runtime ARN for ${tenantSlug}/${agentSlug}`,
      exportName: `${exportPrefix}-RuntimeArn`,
    });
  }
}
