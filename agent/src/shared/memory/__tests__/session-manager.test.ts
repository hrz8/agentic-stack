import type { LocalAgent, Message } from '@strands-agents/sdk';
import {
  AfterInvocationEvent,
  BeforeInvocationEvent,
  MessageAddedEvent,
  Message as MessageClass,
  TextBlock,
} from '@strands-agents/sdk';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AgentCoreMemorySessionManager } from '../session-manager.js';

// Mock the MemoryClient
vi.mock('../client.js', () => ({
  MemoryClient: class MockMemoryClient {
    listEvents = vi.fn().mockResolvedValue([]);
    createEvent = vi.fn().mockResolvedValue({ event: { eventId: 'evt-1' } });
    retrieveMemoryRecords = vi.fn().mockResolvedValue([]);
    deleteEvent = vi.fn().mockResolvedValue(undefined);
  },
}));

type MockAgent = LocalAgent & { _hooks: Map<unknown, Array<(event: unknown) => void | Promise<void>>> };

function createMockAgent(): MockAgent {
  const hooks = new Map<unknown, Array<(event: unknown) => void | Promise<void>>>();
  return {
    messages: [] as Message[],
    appState: {} as LocalAgent['appState'],
    toolRegistry: {} as LocalAgent['toolRegistry'],
    _hooks: hooks,
    addHook(eventType: unknown, callback: (event: unknown) => void | Promise<void>) {
      if (!hooks.has(eventType)) {
        hooks.set(eventType, []);
      }
      hooks.get(eventType)!.push(callback);
      return () => {
        const arr = hooks.get(eventType);
        if (arr) {
          const idx = arr.indexOf(callback);
          if (idx >= 0) {
            arr.splice(idx, 1);
          }
        }
      };
    },
  } as MockAgent;
}

async function fireHook(
  agent: ReturnType<typeof createMockAgent>,
  eventType: unknown,
  eventData: unknown,
) {
  const callbacks = agent._hooks.get(eventType) ?? [];
  for (const cb of callbacks) {
    await cb(eventData);
  }
}

function getClientMock(sm: AgentCoreMemorySessionManager) {
  // Access the private _client via any
  return (sm as any)._client as {
    listEvents: ReturnType<typeof vi.fn>;
    createEvent: ReturnType<typeof vi.fn>;
    retrieveMemoryRecords: ReturnType<typeof vi.fn>;
  };
}

describe('agentCoreMemorySessionManager', () => {
  let sm: AgentCoreMemorySessionManager;
  let agent: ReturnType<typeof createMockAgent>;

  beforeEach(() => {
    vi.clearAllMocks();
    // Reset static timestamp between tests
    (AgentCoreMemorySessionManager as any)._lastTimestamp = null;

    sm = new AgentCoreMemorySessionManager({
      memoryId: 'mem-test',
      sessionId: 'session-test',
      actorId: 'actor-test',
    });
    agent = createMockAgent();
  });

  afterEach(async () => {
    await sm.close();
  });

  describe('initAgent', () => {
    it('should register three hooks', () => {
      sm.initAgent(agent);

      expect(agent._hooks.get(BeforeInvocationEvent)).toHaveLength(1);
      expect(agent._hooks.get(MessageAddedEvent)).toHaveLength(1);
      expect(agent._hooks.get(AfterInvocationEvent)).toHaveLength(1);
    });
  });

  describe('restore on first invocation', () => {
    it('should load messages from STM on first BeforeInvocationEvent', async () => {
      const clientMock = getClientMock(sm);
      clientMock.listEvents.mockResolvedValueOnce([
        {
          eventId: 'evt-1',
          memoryId: 'mem-test',
          actorId: 'actor-test',
          sessionId: 'session-test',
          eventTimestamp: new Date(),
          payload: [{
            conversational: { content: { text: 'Hi there' }, role: 'USER' },
          }],
        },
      ]);

      sm.initAgent(agent);
      await fireHook(agent, BeforeInvocationEvent, { agent });

      expect(clientMock.listEvents).toHaveBeenCalledOnce();
      expect(agent.messages).toHaveLength(1);
      expect(agent.messages[0]?.role).toBe('user');
    });

    it('should NOT restore on second invocation', async () => {
      const clientMock = getClientMock(sm);
      clientMock.listEvents.mockResolvedValue([]);

      sm.initAgent(agent);
      await fireHook(agent, BeforeInvocationEvent, { agent });
      await fireHook(agent, BeforeInvocationEvent, { agent });

      expect(clientMock.listEvents).toHaveBeenCalledOnce();
    });

    it('should survive listEvents failure gracefully', async () => {
      const clientMock = getClientMock(sm);
      clientMock.listEvents.mockRejectedValueOnce(new Error('Network error'));

      sm.initAgent(agent);
      await fireHook(agent, BeforeInvocationEvent, { agent });

      // Agent continues with empty messages
      expect(agent.messages).toHaveLength(0);
    });
  });

  describe('store messages', () => {
    it('should store message on MessageAddedEvent', async () => {
      const clientMock = getClientMock(sm);
      sm.initAgent(agent);

      const message = new MessageClass({
        role: 'user',
        content: [new TextBlock('Hello')],
      });

      await fireHook(agent, MessageAddedEvent, { agent, message });

      expect(clientMock.createEvent).toHaveBeenCalledOnce();
      const callArgs = clientMock.createEvent.mock.calls[0]![0];
      expect(callArgs.memoryId).toBe('mem-test');
      expect(callArgs.sessionId).toBe('session-test');
      expect(callArgs.actorId).toBe('actor-test');
      expect(callArgs.payload[0].conversational.content.text).toBe('Hello');
      expect(callArgs.payload[0].conversational.role).toBe('USER');
    });

    it('should survive createEvent failure gracefully', async () => {
      const clientMock = getClientMock(sm);
      clientMock.createEvent.mockRejectedValueOnce(new Error('Throttled'));

      sm.initAgent(agent);
      const message = new MessageClass({
        role: 'assistant',
        content: [new TextBlock('Response')],
      });

      // Should not throw
      await fireHook(agent, MessageAddedEvent, { agent, message });
    });
  });

  describe('batching', () => {
    it('should buffer messages when batchSize > 1', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        batchSize: 3,
      });

      const clientMock = getClientMock(sm);
      sm.initAgent(agent);

      const msg = new MessageClass({ role: 'user', content: [new TextBlock('Hello')] });

      // First two messages should be buffered, not sent
      await fireHook(agent, MessageAddedEvent, { agent, message: msg });
      await fireHook(agent, MessageAddedEvent, { agent, message: msg });
      expect(clientMock.createEvent).not.toHaveBeenCalled();

      // Third message triggers flush
      await fireHook(agent, MessageAddedEvent, { agent, message: msg });
      expect(clientMock.createEvent).toHaveBeenCalledOnce();
    });

    it('should flush remaining on AfterInvocationEvent', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        batchSize: 10,
      });

      const clientMock = getClientMock(sm);
      sm.initAgent(agent);

      const msg = new MessageClass({ role: 'user', content: [new TextBlock('Hello')] });
      await fireHook(agent, MessageAddedEvent, { agent, message: msg });
      expect(clientMock.createEvent).not.toHaveBeenCalled();

      // AfterInvocation should flush
      await fireHook(agent, AfterInvocationEvent, { agent });
      expect(clientMock.createEvent).toHaveBeenCalledOnce();
    });
  });

  describe('lTM retrieval', () => {
    it('should retrieve and inject LTM context on first user MessageAddedEvent', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        retrievalConfig: {
          semantic: { topK: 5, relevanceScore: 0.1 },
        },
      });

      const clientMock = getClientMock(sm);

      // Return empty STM but populated LTM
      clientMock.listEvents.mockResolvedValueOnce([]);
      clientMock.retrieveMemoryRecords.mockResolvedValueOnce([
        { memoryRecordId: 'rec-1', content: { text: 'User likes Celsius' }, score: 0.9 },
      ]);

      sm.initAgent(agent);

      // BeforeInvocationEvent no longer triggers LTM (it's deferred to first user MessageAddedEvent).
      await fireHook(agent, BeforeInvocationEvent, { agent });
      expect(clientMock.retrieveMemoryRecords).not.toHaveBeenCalled();

      // Simulate Strands _appendMessage — push then fire MessageAddedEvent.
      const userMsg = new MessageClass({
        role: 'user',
        content: [new TextBlock('What is the weather?')],
      });
      agent.messages.push(userMsg);
      await fireHook(agent, MessageAddedEvent, { agent, message: userMsg });

      // Should have injected context message at the beginning
      expect(agent.messages.length).toBeGreaterThanOrEqual(2);
      const contextMsg = agent.messages[0];
      expect(contextMsg?.role).toBe('user');
      const textContent = contextMsg?.content[0];
      expect(textContent?.type).toBe('textBlock');
      expect((textContent as any).text).toContain('User likes Celsius');
      expect((textContent as any).text).toContain('<customer_context>');
    });

    it('should inject LTM only once across multiple user messages', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        retrievalConfig: {
          semantic: { topK: 5, relevanceScore: 0.1 },
        },
      });

      const clientMock = getClientMock(sm);
      clientMock.retrieveMemoryRecords.mockResolvedValue([
        { memoryRecordId: 'rec-1', content: { text: 'Some memory' }, score: 0.9 },
      ]);

      sm.initAgent(agent);

      const msg1 = new MessageClass({ role: 'user', content: [new TextBlock('First')] });
      agent.messages.push(msg1);
      await fireHook(agent, MessageAddedEvent, { agent, message: msg1 });

      const msg2 = new MessageClass({ role: 'user', content: [new TextBlock('Second')] });
      agent.messages.push(msg2);
      await fireHook(agent, MessageAddedEvent, { agent, message: msg2 });

      expect(clientMock.retrieveMemoryRecords).toHaveBeenCalledOnce();
    });

    it('should not inject LTM when first added message is from assistant', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        retrievalConfig: {
          semantic: { topK: 5, relevanceScore: 0.1 },
        },
      });

      const clientMock = getClientMock(sm);
      sm.initAgent(agent);

      const assistantMsg = new MessageClass({
        role: 'assistant',
        content: [new TextBlock('Hi')],
      });
      agent.messages.push(assistantMsg);
      await fireHook(agent, MessageAddedEvent, { agent, message: assistantMsg });

      expect(clientMock.retrieveMemoryRecords).not.toHaveBeenCalled();
    });

    it('should filter by relevance score', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        retrievalConfig: {
          semantic: { topK: 5, relevanceScore: 0.5 },
        },
      });

      const clientMock = getClientMock(sm);
      clientMock.listEvents.mockResolvedValueOnce([]);
      clientMock.retrieveMemoryRecords.mockResolvedValueOnce([
        { memoryRecordId: 'rec-1', content: { text: 'High relevance' }, score: 0.9 },
        { memoryRecordId: 'rec-2', content: { text: 'Low relevance' }, score: 0.1 },
      ]);

      sm.initAgent(agent);

      const userMsg = new MessageClass({ role: 'user', content: [new TextBlock('query')] });
      agent.messages.push(userMsg);
      await fireHook(agent, MessageAddedEvent, { agent, message: userMsg });

      // Only high-relevance memory should be included
      const contextMsg = agent.messages[0];
      const text = (contextMsg?.content[0] as any)?.text ?? '';
      expect(text).toContain('High relevance');
      expect(text).not.toContain('Low relevance');
    });
  });

  describe('metadata', () => {
    it('should include stateType metadata in stored events', async () => {
      const clientMock = getClientMock(sm);
      sm.initAgent(agent);

      const msg = new MessageClass({ role: 'user', content: [new TextBlock('Hi')] });
      await fireHook(agent, MessageAddedEvent, { agent, message: msg });

      const callArgs = clientMock.createEvent.mock.calls[0]![0];
      expect(callArgs.metadata).toEqual({
        stateType: { stringValue: 'MESSAGE' },
      });
    });

    it('should merge default metadata', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        defaultMetadata: { location: { stringValue: 'NYC' } },
      });

      const clientMock = getClientMock(sm);
      sm.initAgent(agent);

      const msg = new MessageClass({ role: 'user', content: [new TextBlock('Hi')] });
      await fireHook(agent, MessageAddedEvent, { agent, message: msg });

      const callArgs = clientMock.createEvent.mock.calls[0]![0];
      expect(callArgs.metadata.location).toEqual({ stringValue: 'NYC' });
      expect(callArgs.metadata.stateType).toEqual({ stringValue: 'MESSAGE' });
    });
  });

  describe('monotonic timestamp', () => {
    it('should produce increasing timestamps for rapid calls', () => {
      const getTs = (AgentCoreMemorySessionManager as any)._getMonotonicTimestamp.bind(AgentCoreMemorySessionManager);
      const base = new Date('2025-01-01T00:00:00Z');

      const t1 = getTs(base) as Date;
      const t2 = getTs(base) as Date;
      const t3 = getTs(base) as Date;

      expect(t1.getTime()).toBe(base.getTime());
      expect(t2.getTime()).toBe(base.getTime() + 1000);
      expect(t3.getTime()).toBe(base.getTime() + 2000);
    });
  });

  describe('close', () => {
    it('should flush remaining messages on close', async () => {
      await sm.close();
      sm = new AgentCoreMemorySessionManager({
        memoryId: 'mem-test',
        sessionId: 'session-test',
        actorId: 'actor-test',
        batchSize: 100,
      });

      const clientMock = getClientMock(sm);
      sm.initAgent(agent);

      const msg = new MessageClass({ role: 'user', content: [new TextBlock('Pending')] });
      await fireHook(agent, MessageAddedEvent, { agent, message: msg });
      expect(clientMock.createEvent).not.toHaveBeenCalled();

      await sm.close();
      expect(clientMock.createEvent).toHaveBeenCalledOnce();
    });
  });
});
