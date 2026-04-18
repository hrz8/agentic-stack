import type { MemoryStrategyType } from '@aws-sdk/client-bedrock-agentcore-control';
import type { RetrievalConfig } from './config.js';

import {
  BedrockAgentCoreControlClient,
  GetMemoryCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';

export type StrategyInfo = {
  strategyId: string;
  type: MemoryStrategyType;
  /** Namespace template with `{memoryStrategyId}` / `{actorId}` / `{sessionId}` placeholders. */
  namespaceTemplate: string;
};

/**
 * Fetch LTM strategies for a memory and return their IDs + namespace templates.
 * Namespace templates still contain placeholders — substitute with concrete IDs at query time.
 */
export async function discoverMemoryStrategies(
  memoryId: string,
  region: string,
): Promise<StrategyInfo[]> {
  const client = new BedrockAgentCoreControlClient({ region });
  const response = await client.send(new GetMemoryCommand({ memoryId }));

  const strategies = response.memory?.strategies ?? [];
  return strategies.flatMap((s) => {
    // `namespaces` is deprecated in favor of `namespaceTemplates`, but older memories
    // and the current AWS API response still populate only `namespaces`. Prefer the new
    // field and fall back to the legacy one.
    const template = s.namespaceTemplates?.[0]
      ?? (s as { namespaces?: string[] }).namespaces?.[0];
    if (!s.strategyId || !s.type || !template) {
      return [];
    }
    return [{
      strategyId: s.strategyId,
      type: s.type,
      namespaceTemplate: template,
    }];
  });
}

export type BuildRetrievalConfigOptions = {
  topK?: number;
  relevanceScore?: number;
};

/**
 * Turn discovered strategies into a retrievalConfig keyed by concrete namespace.
 * Substitutes `{memoryStrategyId}`, `{actorId}`, and `{sessionId}` placeholders.
 */
export function buildRetrievalConfig(
  strategies: StrategyInfo[],
  actorId: string,
  sessionId: string,
  options: BuildRetrievalConfigOptions = {},
): Record<string, RetrievalConfig> | undefined {
  if (strategies.length === 0) {
    return undefined;
  }
  const { topK = 10, relevanceScore = 0.2 } = options;
  const config: Record<string, RetrievalConfig> = {};
  for (const s of strategies) {
    const namespace = s.namespaceTemplate
      .replaceAll('{memoryStrategyId}', s.strategyId)
      .replaceAll('{actorId}', actorId)
      .replaceAll('{sessionId}', sessionId);
    config[namespace] = {
      topK,
      relevanceScore,
      strategyId: s.strategyId,
    };
  }
  return config;
}
