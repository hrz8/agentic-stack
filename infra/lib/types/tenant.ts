import type * as agentcore from '@aws-cdk/aws-bedrock-agentcore-alpha';
import type { Construct } from 'constructs';

import type { Stage } from '../config.js';
import type { BedrockKnowledgeBaseConstructProps } from '../constructs/bedrock-kb.js';
import type { AgentEnvSpec, SecretSource } from '../helpers/agent-env.js';

/**
 * Pure type module for tenant/agent configuration. Imports here are all
 * `import type`-only so this file participates in no runtime dependency
 * graph; classes and helpers can import these types without ever closing
 * a cycle. If you need to add runtime values (factories, helpers), put
 * them in `helpers/` or `tenants/` instead.
 */

/**
 * Agent declaration. `env` (with optional `byStage`/`fromTenant` markers)
 * and `secretSources` are everything the agent code reads at runtime. IAM
 * grants on tenant-shared resources are owned by the tenant's `bootstrap`
 * function because they're a property of how the resource gets used, not
 * of what the agent itself declares.
 *
 * The generic `TResources` matches the tenant's resource shape and flows
 * through `fromTenant(...)` extractors. Annotate the parameter inline at
 * the call site (`fromTenant((r: MyResources) => ...)`) for type safety.
 */
export type AgentConfig<TResources = unknown> = {
  readonly agentSlug: string;
  readonly dockerAssetPath: string;
  readonly dockerfile: string;
  readonly protocol: agentcore.ProtocolType;
  readonly env?: AgentEnvSpec<TResources>;
  readonly secretSources?: readonly SecretSource[];
  readonly kbProps?: Partial<BedrockKnowledgeBaseConstructProps>;
};

export type TenantBootstrapContext = {
  readonly stage: Stage;
  readonly tenantSlug: string;
};

/**
 * Agent post-construct callback. Runs once after the agent's runtime is
 * created, with the underlying `agentcore.Runtime` for that agent. Used by
 * tenant resource owners to bind capabilities to consuming agents — IAM
 * grants today, tagging or other plumbing tomorrow.
 */
export type AgentHook = (runtime: agentcore.Runtime) => void;

/**
 * Output of a tenant's `bootstrap` function: the resource bag that agents
 * reference via `fromTenant(...)` plus any agent hooks the resource
 * owners want applied. The function runs once per tenant stack, before
 * agents are constructed; hooks fire as each agent's runtime is created.
 */
export type TenantBootstrapResult<TResources> = {
  readonly resources: TResources;
  /** Hooks invoked per tenant agent after its runtime is constructed, keyed by agentSlug. */
  readonly agentHooks?: Readonly<Record<string, AgentHook>>;
};

/**
 * Tenant bootstrap function. Provisions tenant-scoped resources (DynamoDB
 * caches, shared secrets, etc.) and returns them along with any agent
 * hooks they need wired up. See `tenants/mab.ts` for an example.
 */
export type TenantBootstrap<TResources> = (
  scope: Construct,
  ctx: TenantBootstrapContext,
) => TenantBootstrapResult<TResources>;

export type TenantConfig<TResources = unknown> = {
  readonly slug: string;
  readonly agents: AgentConfig<TResources>[];
  readonly bootstrap?: TenantBootstrap<TResources>;
};
