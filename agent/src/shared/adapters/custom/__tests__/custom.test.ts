import type { Agent, AgentStreamEvent, MessageData } from '@strands-agents/sdk';

import type { ChatSSEEvent } from '../../../sse/types.js';
import type { ChatRequest } from '../schema.js';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CustomAdapter } from '../adapter.js';

// --- Helpers to create typed Strands events ---

function textDeltaEvent(text: string): AgentStreamEvent {
  return {
    type: 'modelStreamUpdateEvent',
    agent: {} as never,
    event: {
      type: 'modelContentBlockDeltaEvent',
      delta: { type: 'textDelta', text },
    },
  } as unknown as AgentStreamEvent;
}

function toolUseStartEvent(name: string, toolUseId: string): AgentStreamEvent {
  return {
    type: 'modelStreamUpdateEvent',
    agent: {} as never,
    event: {
      type: 'modelContentBlockStartEvent',
      start: { type: 'toolUseStart', name, toolUseId },
    },
  } as unknown as AgentStreamEvent;
}

function toolResultEvent(toolUseId: string, name: string, result: unknown): AgentStreamEvent {
  return {
    type: 'afterToolCallEvent',
    agent: {} as never,
    toolUse: { name, toolUseId },
    result,
  } as unknown as AgentStreamEvent;
}

function lifecycleEvent(eventType: string): AgentStreamEvent {
  return {
    type: eventType,
    agent: {} as never,
  } as unknown as AgentStreamEvent;
}

// --- Mock Agent Factory ---

let mockStream: (...args: unknown[]) => AsyncGenerator<AgentStreamEvent>;

function createMockAgentFactory() {
  return vi.fn((_options?: { messages?: MessageData[]; plugins?: unknown[] }) => ({
    stream: (...args: unknown[]) => mockStream(...args),
  }) as unknown as Agent);
}

// --- Helpers ---

function setMockStreamEvents(events: AgentStreamEvent[]) {
  mockStream = vi.fn(async function* () {
    for (const event of events) {
      yield event;
    }
  });
}

function setMockStreamError(error: Error) {
  mockStream = vi.fn(async function* () {
    throw error;

    yield undefined as never;
  });
}

async function collectEvents(gen: AsyncGenerator<ChatSSEEvent>): Promise<ChatSSEEvent[]> {
  const events: ChatSSEEvent[] = [];
  for await (const event of gen) {
    events.push(event);
  }
  return events;
}

function baseInput(overrides?: Partial<ChatRequest>): ChatRequest {
  return {
    messages: [{ role: 'user', content: 'Hello' }],
    ...overrides,
  };
}

// --- Tests ---

describe('customAdapter', () => {
  beforeEach(() => {
    setMockStreamEvents([]);
  });

  describe('event mapping', () => {
    it('should map text delta events', async () => {
      setMockStreamEvents([textDeltaEvent('Hello ')]);

      const adapter = new CustomAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({ type: 'text-delta', delta: 'Hello ' });
    });

    it('should map tool-start events', async () => {
      setMockStreamEvents([toolUseStartEvent('get_weather', 'tu_1')]);

      const adapter = new CustomAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events[0]).toEqual({ type: 'tool-start', name: 'get_weather', toolUseId: 'tu_1' });
    });

    it('should map tool-result events', async () => {
      setMockStreamEvents([toolResultEvent('tu_1', 'get_weather', { temp: 25 })]);

      const adapter = new CustomAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events[0]).toEqual({
        type: 'tool-result',
        name: 'get_weather',
        toolUseId: 'tu_1',
        result: { temp: 25 },
      });
    });

    it('should filter out unmappable lifecycle events', async () => {
      setMockStreamEvents([
        lifecycleEvent('agentStartEvent'),
        textDeltaEvent('Hi'),
        lifecycleEvent('agentEndEvent'),
      ]);

      const adapter = new CustomAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({ type: 'text-delta', delta: 'Hi' });
    });
  });

  describe('error handling', () => {
    it('should yield error event when agent throws', async () => {
      setMockStreamError(new Error('Agent failed'));

      const adapter = new CustomAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({ type: 'error', message: 'Agent failed' });
    });
  });

  describe('stateless mode (no threadId)', () => {
    it('should pass prior messages to createAgent for multi-turn context', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new CustomAdapter({ createAgent: factory });
      await collectEvents(adapter.run(baseInput({
        messages: [
          { role: 'user', content: 'weather in NYC' },
          { role: 'assistant', content: 'NYC is 72°F' },
          { role: 'user', content: 'what about tomorrow?' },
        ],
      })));

      expect(factory).toHaveBeenCalledWith({
        messages: [
          { role: 'user', content: [{ text: 'weather in NYC' }] },
          { role: 'assistant', content: [{ text: 'NYC is 72°F' }] },
        ],
      });
      expect(mockStream).toHaveBeenCalledWith('what about tomorrow?');
    });

    it('should pass undefined messages when there are no prior messages', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new CustomAdapter({ createAgent: factory });
      await collectEvents(adapter.run(baseInput({
        messages: [{ role: 'user', content: 'hello' }],
      })));

      expect(factory).toHaveBeenCalledWith({ messages: undefined });
    });

    it('should create a new agent for each run() call', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new CustomAdapter({ createAgent: factory });

      await collectEvents(adapter.run(baseInput()));
      await collectEvents(adapter.run(baseInput()));

      expect(factory).toHaveBeenCalledTimes(2);
    });
  });

  describe('stateful mode (with threadId)', () => {
    it('should create agent without pre-seeded messages', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new CustomAdapter({ createAgent: factory });
      await collectEvents(adapter.run(baseInput({
        threadId: 'thread-1',
        messages: [{ role: 'user', content: 'hello' }],
      })));

      expect(factory).toHaveBeenCalledWith({ plugins: undefined });
      expect(mockStream).toHaveBeenCalledWith('hello');
    });

    it('should reuse agent across calls with same threadId', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new CustomAdapter({ createAgent: factory });

      await collectEvents(adapter.run(baseInput({
        threadId: 'thread-1',
        messages: [{ role: 'user', content: 'first' }],
      })));
      await collectEvents(adapter.run(baseInput({
        threadId: 'thread-1',
        messages: [{ role: 'user', content: 'second' }],
      })));

      expect(factory).toHaveBeenCalledTimes(1);
      expect(mockStream).toHaveBeenCalledTimes(2);
      expect(mockStream).toHaveBeenNthCalledWith(1, 'first');
      expect(mockStream).toHaveBeenNthCalledWith(2, 'second');
    });

    it('should create separate agents for different threadIds', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new CustomAdapter({ createAgent: factory });

      await collectEvents(adapter.run(baseInput({
        threadId: 'thread-1',
        messages: [{ role: 'user', content: 'hello' }],
      })));
      await collectEvents(adapter.run(baseInput({
        threadId: 'thread-2',
        messages: [{ role: 'user', content: 'hello' }],
      })));

      expect(factory).toHaveBeenCalledTimes(2);
    });

    it('should extract only the last user message regardless of full history', async () => {
      setMockStreamEvents([]);

      const adapter = new CustomAdapter({ createAgent: createMockAgentFactory() });
      await collectEvents(adapter.run(baseInput({
        threadId: 'thread-1',
        messages: [
          { role: 'user', content: 'first' },
          { role: 'assistant', content: 'reply' },
          { role: 'user', content: 'second' },
        ],
      })));

      expect(mockStream).toHaveBeenCalledWith('second');
    });
  });
});
