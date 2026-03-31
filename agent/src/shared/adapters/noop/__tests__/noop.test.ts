import type { Agent, AgentStreamEvent, MessageData } from '@strands-agents/sdk';

import type { RawStreamEvent } from '../../../sse/types.js';
import type { ChatRequest } from '../../custom/schema.js';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NoopAdapter } from '../adapter.js';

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

// --- Mock Agent Factory ---

let mockStream: (...args: unknown[]) => AsyncGenerator<AgentStreamEvent>;

function createMockAgentFactory() {
  return vi.fn((_messages?: MessageData[]) => ({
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

function setMockStreamError(error: unknown) {
  mockStream = vi.fn(async function* () {
    throw error;

    yield undefined as never;
  });
}

async function collectEvents(gen: AsyncGenerator<RawStreamEvent>): Promise<RawStreamEvent[]> {
  const events: RawStreamEvent[] = [];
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

describe('noopAdapter', () => {
  beforeEach(() => {
    setMockStreamEvents([]);
  });

  describe('event pass-through', () => {
    it('should yield raw AgentStreamEvent objects unchanged', async () => {
      const rawEvents = [
        textDeltaEvent('Hello '),
        textDeltaEvent('world!'),
      ];
      setMockStreamEvents(rawEvents);

      const adapter = new NoopAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events).toHaveLength(2);
      expect(events[0]).toBe(rawEvents[0]);
      expect(events[1]).toBe(rawEvents[1]);
    });
  });

  describe('error handling', () => {
    it('should yield error event when agent throws', async () => {
      setMockStreamError(new Error('Agent failed'));

      const adapter = new NoopAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({ type: 'error', message: 'Agent failed' });
    });

    it('should handle non-Error throws', async () => {
      setMockStreamError('string error');

      const adapter = new NoopAdapter({ createAgent: createMockAgentFactory() });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events).toHaveLength(1);
      expect(events[0]).toEqual({ type: 'error', message: 'string error' });
    });
  });

  describe('stateless mode (no threadId)', () => {
    it('should pass prior messages to createAgent for multi-turn context', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new NoopAdapter({ createAgent: factory });
      await collectEvents(adapter.run(baseInput({
        messages: [
          { role: 'user', content: 'weather in NYC' },
          { role: 'assistant', content: 'NYC is 72°F' },
          { role: 'user', content: 'what about tomorrow?' },
        ],
      })));

      expect(factory).toHaveBeenCalledWith([
        { role: 'user', content: [{ text: 'weather in NYC' }] },
        { role: 'assistant', content: [{ text: 'NYC is 72°F' }] },
      ]);
      expect(mockStream).toHaveBeenCalledWith('what about tomorrow?');
    });

    it('should pass undefined when there are no prior messages', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new NoopAdapter({ createAgent: factory });
      await collectEvents(adapter.run(baseInput({
        messages: [{ role: 'user', content: 'hello' }],
      })));

      expect(factory).toHaveBeenCalledWith(undefined);
      expect(mockStream).toHaveBeenCalledWith('hello');
    });

    it('should create a new agent for each run() call', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new NoopAdapter({ createAgent: factory });

      await collectEvents(adapter.run(baseInput()));
      await collectEvents(adapter.run(baseInput()));

      expect(factory).toHaveBeenCalledTimes(2);
    });
  });

  describe('stateful mode (with threadId)', () => {
    it('should create agent without pre-seeded messages', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new NoopAdapter({ createAgent: factory });
      await collectEvents(adapter.run(baseInput({
        threadId: 'thread-1',
        messages: [{ role: 'user', content: 'hello' }],
      })));

      expect(factory).toHaveBeenCalledWith();
      expect(mockStream).toHaveBeenCalledWith('hello');
    });

    it('should reuse agent across calls with same threadId', async () => {
      setMockStreamEvents([]);
      const factory = createMockAgentFactory();

      const adapter = new NoopAdapter({ createAgent: factory });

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

      const adapter = new NoopAdapter({ createAgent: factory });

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

      const adapter = new NoopAdapter({ createAgent: createMockAgentFactory() });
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
