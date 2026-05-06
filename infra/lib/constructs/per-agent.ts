import type { Stage } from '../config';

import * as agentcore from '@aws-cdk/aws-bedrock-agentcore-alpha';
import { CfnOutput, Stack } from 'aws-cdk-lib';
import { Construct } from 'constructs';

import { AgentCoreRuntime, type AgentCoreRuntimeProps } from './agentcore-runtime';
import { BedrockKnowledgeBaseConstruct, type BedrockKnowledgeBaseConstructProps } from './bedrock-kb';

export interface PerAgentConstructProps {
  readonly tenantSlug: string;
  readonly agentSlug: string;
  readonly stage: Stage;
  readonly dockerAssetPath: string;
  readonly dockerfile: string;
  readonly protocol: agentcore.ProtocolType;
  readonly kbProps?: Partial<BedrockKnowledgeBaseConstructProps>;
  readonly runtimeProps?: Partial<Omit<AgentCoreRuntimeProps, 'agentName' | 'dockerAssetPath' | 'dockerfile' | 'stage' | 'protocol'>>;
}

export class PerAgentConstruct extends Construct {
  readonly runtime: AgentCoreRuntime;
  readonly kb: BedrockKnowledgeBaseConstruct;

  constructor(scope: Construct, id: string, props: PerAgentConstructProps) {
    super(scope, id);

    const { tenantSlug, agentSlug, stage, dockerAssetPath, dockerfile, protocol, kbProps, runtimeProps } = props;

    const kb = new BedrockKnowledgeBaseConstruct(this, 'KnowledgeBase', {
      tenantSlug,
      agentSlug,
      stage,
      ...kbProps,
    });

    const runtime = new AgentCoreRuntime(this, 'Runtime', {
      agentName: `${tenantSlug}-${agentSlug}`,
      dockerAssetPath,
      dockerfile,
      protocol,
      stage,
      kbId: kb.kbId,
      kbArn: kb.kbArn,
      ...runtimeProps,
    });

    this.kb = kb;
    this.runtime = runtime;

    const exportPrefix = `${stage}-${tenantSlug}-${agentSlug}`;
    const stack = Stack.of(this);

    new CfnOutput(stack, `${pascal(tenantSlug)}${pascal(agentSlug)}RuntimeUrl`, {
      value: this.runtime.runtimeUrl,
      description: `AgentCore Runtime URL for ${tenantSlug}/${agentSlug}`,
      exportName: `${exportPrefix}-RuntimeUrl`,
    });

    new CfnOutput(stack, `${pascal(tenantSlug)}${pascal(agentSlug)}RuntimeArn`, {
      value: this.runtime.runtimeArn,
      description: `AgentCore Runtime ARN for ${tenantSlug}/${agentSlug}`,
      exportName: `${exportPrefix}-RuntimeArn`,
    });

    new CfnOutput(stack, `${pascal(tenantSlug)}${pascal(agentSlug)}KbId`, {
      value: kb.kbId,
      description: `Bedrock KB ID for ${tenantSlug}/${agentSlug}`,
      exportName: `${exportPrefix}-KbId`,
    });

    new CfnOutput(stack, `${pascal(tenantSlug)}${pascal(agentSlug)}KbArn`, {
      value: kb.kbArn,
      description: `Bedrock KB ARN for ${tenantSlug}/${agentSlug}`,
      exportName: `${exportPrefix}-KbArn`,
    });
  }
}

function pascal(slug: string): string {
  return slug
    .split('-')
    .filter(s => s.length > 0)
    .map(s => s[0]!.toUpperCase() + s.slice(1))
    .join('');
}