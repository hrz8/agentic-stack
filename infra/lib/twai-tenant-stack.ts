import type { StackProps } from 'aws-cdk-lib';
import type * as kms from 'aws-cdk-lib/aws-kms';
import type { Construct } from 'constructs';

import type { Stage } from './config.js';
import type { AgentConfig, TenantBootstrap, TenantBootstrapResult } from './types/tenant.js';

import { Stack } from 'aws-cdk-lib';

import { TenantAgentConstruct } from './constructs/tenant-agent.js';
import { resolveAgentEnv, resolveSecretSources } from './helpers/agent-env.js';
import { pascal } from './helpers/pascal.js';

const STACK_NAME_PREFIX = 'TwaiTenantStack';

export type TwaiTenantStackProps<TResources = unknown> = StackProps & {
  readonly stage: Stage;
  readonly tenantSlug: string;
  readonly agents: AgentConfig<TResources>[];
  readonly memoryKey?: kms.IKey;
  readonly bootstrap?: TenantBootstrap<TResources>;
};

export class TwaiTenantStack<TResources = unknown> extends Stack {
  constructor(scope: Construct, id: string, props: TwaiTenantStackProps<TResources>) {
    super(scope, `${STACK_NAME_PREFIX}-${id}`, props);

    const { stage, tenantSlug, agents, memoryKey, bootstrap } = props;

    // Tenant bootstrap — runs once before agents so resource tokens are
    // available when agents resolve their env.
    let bootstrapped: TenantBootstrapResult<TResources> | undefined;
    if (bootstrap !== undefined) {
      if (typeof bootstrap !== 'function') {
        throw new TypeError(
          `bootstrap for tenant '${tenantSlug}' is not a function (got ${typeof bootstrap}). `
          + 'Expected (scope, ctx) => TenantBootstrapResult.',
        );
      }
      bootstrapped = bootstrap(this, { stage, tenantSlug });
    }

    const tenantResources = bootstrapped?.resources;
    const agentHooks = bootstrapped?.agentHooks;

    for (const agent of agents) {
      // Lower static config to runtime values: byStage / fromTenant / SecretSource markers expand here.
      const resolvedEnv = resolveAgentEnv(agent.env, stage, tenantResources);
      const resolvedSecrets = resolveSecretSources(agent.secretSources, stage);

      // KB + Memory + Runtime, one construct tenant agent. memoryKey flows in from TwaiStack (Prod only).
      const tenantAgent = new TenantAgentConstruct(this, `Agent${pascal(agent.agentSlug)}`, {
        tenantSlug,
        agentSlug: agent.agentSlug,
        stage,
        dockerAssetPath: agent.dockerAssetPath,
        dockerfile: agent.dockerfile,
        protocol: agent.protocol,
        memoryKey,
        kbProps: agent.kbProps,
        runtimeProps: {
          environmentVariables: resolvedEnv,
          secrets: resolvedSecrets,
        },
      });

      // Tenant-owned hook for IAM grants or other tenant's agent plumbing.
      const hook = agentHooks?.[agent.agentSlug];
      if (hook !== undefined) {
        if (typeof hook !== 'function') {
          throw new TypeError(
            `agentHooks['${agent.agentSlug}'] for tenant '${tenantSlug}' is not a function `
            + `(got ${typeof hook}). Expected (runtime: agentcore.Runtime) => void.`,
          );
        }
        hook(tenantAgent.runtime.runtime);
      }
    }
  }
}
