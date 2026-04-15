import type { MetadataMap } from './types.js';

import { z } from 'zod';

export const RetrievalConfigSchema = z.object({
  topK: z.number().int().positive().max(1000).default(10),
  relevanceScore: z.number().min(0).max(1).default(0.2),
  strategyId: z.string().optional(),
  initializationQuery: z.string().optional(),
});

export type RetrievalConfig = z.infer<typeof RetrievalConfigSchema>;

const MetadataValueSchema = z.object({ stringValue: z.string() });

export const AgentCoreMemoryConfigSchema = z.object({
  memoryId: z.string().min(1),
  sessionId: z.string().min(1),
  actorId: z.string().min(1),
  retrievalConfig: z.record(z.string(), RetrievalConfigSchema).optional(),
  batchSize: z.number().int().min(1).max(100).default(1),
  flushIntervalMs: z.number().positive().optional(),
  contextTag: z.string().min(1).default('customer_context'),
  filterRestoredToolContext: z.boolean().default(false),
  defaultMetadata: z.record(z.string(), MetadataValueSchema).optional(),
  metadataProvider: z.optional(
    z.custom<() => Record<string, { stringValue: string }>>(val => typeof val === 'function'),
  ),
});

export type AgentCoreMemoryConfig = z.infer<typeof AgentCoreMemoryConfigSchema>;

/**
 * Normalize plain string metadata values to `{ stringValue: value }` format.
 */
export function normalizeMetadata(raw: Record<string, string | { stringValue: string }>): MetadataMap {
  const result: MetadataMap = {};
  for (const [key, value] of Object.entries(raw)) {
    result[key] = typeof value === 'string' ? { stringValue: value } : value;
  }
  return result;
}
