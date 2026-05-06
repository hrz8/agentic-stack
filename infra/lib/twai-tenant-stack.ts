import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import type { Stage } from './config';

import * as agentcore from '@aws-cdk/aws-bedrock-agentcore-alpha';
import { Stack } from 'aws-cdk-lib';

import { PerAgentConstruct, type PerAgentConstructProps } from './constructs/per-agent';

export interface AgentConfig {
  readonly agentSlug: string;
  readonly dockerAssetPath: string;
  readonly dockerfile: string;
  readonly protocol: agentcore.ProtocolType;
  readonly kbProps?: Partial<PerAgentConstructProps['kbProps']>;
  readonly runtimeProps?: Partial<PerAgentConstructProps['runtimeProps']>;
}

export interface TwaiTenantStackProps extends StackProps {
  readonly stage: Stage;
  readonly tenantSlug: string;
  readonly agents: AgentConfig[];
}

export class TwaiTenantStack extends Stack {
  constructor(scope: Construct, id: string, props: TwaiTenantStackProps) {
    super(scope, id);

    const { stage, tenantSlug, agents } = props;

    for (const agent of agents) {
      new PerAgentConstruct(this, `Agent${pascal(agent.agentSlug)}`, {
        tenantSlug,
        agentSlug: agent.agentSlug,
        stage,
        dockerAssetPath: agent.dockerAssetPath,
        dockerfile: agent.dockerfile,
        protocol: agent.protocol,
        kbProps: agent.kbProps,
        runtimeProps: agent.runtimeProps,
      });
    }
  }
}

function pascal(slug: string): string {
  return slug
    .split('-')
    .filter(s => s.length > 0)
    .map(s => s[0]!.toUpperCase() + s.slice(1))
    .join('');
}