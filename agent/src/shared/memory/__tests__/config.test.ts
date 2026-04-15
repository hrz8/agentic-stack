import { describe, expect, it } from 'vitest';
import { AgentCoreMemoryConfigSchema, normalizeMetadata, RetrievalConfigSchema } from '../config.js';

describe('retrievalConfigSchema', () => {
  it('should apply defaults', () => {
    const result = RetrievalConfigSchema.parse({});
    expect(result.topK).toBe(10);
    expect(result.relevanceScore).toBe(0.2);
    expect(result.strategyId).toBeUndefined();
    expect(result.initializationQuery).toBeUndefined();
  });

  it('should accept valid config', () => {
    const result = RetrievalConfigSchema.parse({
      topK: 5,
      relevanceScore: 0.8,
      strategyId: 'my-strategy',
      initializationQuery: 'hello',
    });
    expect(result.topK).toBe(5);
    expect(result.relevanceScore).toBe(0.8);
  });

  it('should reject topK <= 0', () => {
    expect(() => RetrievalConfigSchema.parse({ topK: 0 })).toThrow();
  });

  it('should reject relevanceScore > 1', () => {
    expect(() => RetrievalConfigSchema.parse({ relevanceScore: 1.5 })).toThrow();
  });
});

describe('agentCoreMemoryConfigSchema', () => {
  const validConfig = {
    memoryId: 'mem-123',
    sessionId: 'session-456',
    actorId: 'user-789',
  };

  it('should parse minimal valid config with defaults', () => {
    const result = AgentCoreMemoryConfigSchema.parse(validConfig);
    expect(result.memoryId).toBe('mem-123');
    expect(result.sessionId).toBe('session-456');
    expect(result.actorId).toBe('user-789');
    expect(result.batchSize).toBe(1);
    expect(result.contextTag).toBe('customer_context');
    expect(result.filterRestoredToolContext).toBe(false);
    expect(result.flushIntervalMs).toBeUndefined();
    expect(result.retrievalConfig).toBeUndefined();
    expect(result.defaultMetadata).toBeUndefined();
  });

  it('should reject empty memoryId', () => {
    expect(() => AgentCoreMemoryConfigSchema.parse({ ...validConfig, memoryId: '' })).toThrow();
  });

  it('should reject missing sessionId', () => {
    expect(() => AgentCoreMemoryConfigSchema.parse({ memoryId: 'mem-123', actorId: 'user' })).toThrow();
  });

  it('should reject batchSize < 1', () => {
    expect(() => AgentCoreMemoryConfigSchema.parse({ ...validConfig, batchSize: 0 })).toThrow();
  });

  it('should reject batchSize > 100', () => {
    expect(() => AgentCoreMemoryConfigSchema.parse({ ...validConfig, batchSize: 101 })).toThrow();
  });

  it('should accept retrieval config', () => {
    const result = AgentCoreMemoryConfigSchema.parse({
      ...validConfig,
      retrievalConfig: {
        semantic: { topK: 5 },
        preferences: { topK: 3, relevanceScore: 0.5 },
      },
    });
    expect(result.retrievalConfig?.semantic?.topK).toBe(5);
    expect(result.retrievalConfig?.preferences?.relevanceScore).toBe(0.5);
  });

  it('should accept defaultMetadata', () => {
    const result = AgentCoreMemoryConfigSchema.parse({
      ...validConfig,
      defaultMetadata: { location: { stringValue: 'NYC' } },
    });
    expect(result.defaultMetadata?.location?.stringValue).toBe('NYC');
  });
});

describe('normalizeMetadata', () => {
  it('should wrap plain strings', () => {
    const result = normalizeMetadata({ key: 'value' });
    expect(result).toEqual({ key: { stringValue: 'value' } });
  });

  it('should pass through existing MetadataValue objects', () => {
    const result = normalizeMetadata({ key: { stringValue: 'value' } });
    expect(result).toEqual({ key: { stringValue: 'value' } });
  });
});
