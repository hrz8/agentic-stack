import type { AGUIEvent, RunAgentInput } from '@ag-ui/core';
import type { AgentStreamEvent } from '@strands-agents/sdk';

import { describe, expect, it, vi } from 'vitest';
import { StrandsAguiAdapter } from '../adapter.js';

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

function toolUseInputDeltaEvent(input: string): AgentStreamEvent {
  return {
    type: 'modelStreamUpdateEvent',
    agent: {} as never,
    event: {
      type: 'modelContentBlockDeltaEvent',
      delta: { type: 'toolUseInputDelta', input },
    },
  } as unknown as AgentStreamEvent;
}

function contentBlockStopEvent(): AgentStreamEvent {
  return {
    type: 'modelStreamUpdateEvent',
    agent: {} as never,
    event: { type: 'modelContentBlockStopEvent' },
  } as unknown as AgentStreamEvent;
}

function toolResultEvent(toolUseId: string, text: string): AgentStreamEvent {
  return {
    type: 'toolResultEvent',
    agent: {} as never,
    result: {
      toolUseId,
      status: 'success',
      content: [{ text }],
    },
  } as unknown as AgentStreamEvent;
}

function toolStreamStateEvent(state: Record<string, unknown>): AgentStreamEvent {
  return {
    type: 'toolStreamUpdateEvent',
    agent: {} as never,
    event: { data: { state } },
  } as unknown as AgentStreamEvent;
}

function createMockAgent(events: AgentStreamEvent[]) {
  const mockAgent = {
    model: {} as never,
    systemPrompt: 'Test prompt',
    toolRegistry: {
      list: () => [],
      get: () => undefined,
      add: vi.fn(),
      remove: vi.fn(),
    },
    stream: vi.fn(async function* () {
      for (const event of events) {
        yield event;
      }
    }),
  };
  return mockAgent;
}

async function collectEvents(gen: AsyncGenerator<AGUIEvent>): Promise<AGUIEvent[]> {
  const events: AGUIEvent[] = [];
  for await (const event of gen) {
    events.push(event);
  }
  return events;
}

function baseInput(overrides?: Record<string, unknown>): RunAgentInput {
  return {
    threadId: 'thread-1',
    runId: 'run-1',
    messages: [{ id: 'msg-1', role: 'user', content: 'Hello' }],
    ...overrides,
  } as RunAgentInput;
}

describe('strandsAguiAdapter', () => {
  describe('text streaming', () => {
    it('should emit TEXT_MESSAGE_START, CONTENT, END for text deltas', async () => {
      const agent = createMockAgent([
        textDeltaEvent('Hello '),
        textDeltaEvent('world!'),
      ]);

      const adapter = new StrandsAguiAdapter({
        agent: agent as never,
        name: 'test',
      });

      const events = await collectEvents(adapter.run(baseInput()));

      expect(events[0]!.type).toBe('RUN_STARTED');

      const textStart = events.find(e => e.type === 'TEXT_MESSAGE_START');
      expect(textStart).toBeDefined();
      expect(textStart).toHaveProperty('role', 'assistant');

      const textContents = events.filter(e => e.type === 'TEXT_MESSAGE_CONTENT');
      expect(textContents).toHaveLength(2);
      expect((textContents[0] as { delta: string }).delta).toBe('Hello ');
      expect((textContents[1] as { delta: string }).delta).toBe('world!');

      const textEnd = events.find(e => e.type === 'TEXT_MESSAGE_END');
      expect(textEnd).toBeDefined();

      expect(events.at(-1)!.type).toBe('RUN_FINISHED');
    });

    it('should emit TEXT_MESSAGE_START only once', async () => {
      const agent = createMockAgent([
        textDeltaEvent('a'),
        textDeltaEvent('b'),
        textDeltaEvent('c'),
      ]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput()));

      const starts = events.filter(e => e.type === 'TEXT_MESSAGE_START');
      expect(starts).toHaveLength(1);
    });
  });

  describe('tool call lifecycle', () => {
    it('should emit TOOL_CALL_START, ARGS, END on contentBlockStop', async () => {
      const agent = createMockAgent([
        toolUseStartEvent('get_weather', 'tu_1'),
        toolUseInputDeltaEvent('{"city":'),
        toolUseInputDeltaEvent('"Tokyo"}'),
        contentBlockStopEvent(),
      ]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput()));

      const toolStart = events.find(e => e.type === 'TOOL_CALL_START');
      expect(toolStart).toBeDefined();
      expect(toolStart).toHaveProperty('toolCallName', 'get_weather');
      expect(toolStart).toHaveProperty('toolCallId', 'tu_1');

      const toolArgs = events.find(e => e.type === 'TOOL_CALL_ARGS');
      expect(toolArgs).toBeDefined();
      expect((toolArgs as { delta: string }).delta).toBe('{"city":"Tokyo"}');

      const toolEnd = events.find(e => e.type === 'TOOL_CALL_END');
      expect(toolEnd).toBeDefined();
      expect(toolEnd).toHaveProperty('toolCallId', 'tu_1');
    });
  });

  describe('tool result', () => {
    it('should emit TOOL_CALL_RESULT for tool result events', async () => {
      const agent = createMockAgent([
        toolUseStartEvent('get_weather', 'tu_1'),
        toolUseInputDeltaEvent('{}'),
        contentBlockStopEvent(),
        toolResultEvent('tu_1', '{"temp":25}'),
      ]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput()));

      const result = events.find(e => e.type === 'TOOL_CALL_RESULT');
      expect(result).toBeDefined();
      expect(result).toHaveProperty('toolCallId', 'tu_1');
      expect((result as { content: string }).content).toBe('{"temp":25}');
    });

    it('should skip TOOL_CALL_RESULT for frontend tools', async () => {
      const agent = createMockAgent([
        toolUseStartEvent('set_theme', 'tu_1'),
        toolUseInputDeltaEvent('{"color":"red"}'),
        contentBlockStopEvent(),
        toolResultEvent('tu_1', 'done'),
      ]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput({
        tools: [{ name: 'set_theme', description: 'Set theme', parameters: {} }],
      })));

      const results = events.filter(e => e.type === 'TOOL_CALL_RESULT');
      expect(results).toHaveLength(0);
    });
  });

  describe('state snapshot', () => {
    it('should emit STATE_SNAPSHOT from tool stream data', async () => {
      const agent = createMockAgent([
        toolStreamStateEvent({ count: 42 }),
      ]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput()));

      const snapshot = events.find(e => e.type === 'STATE_SNAPSHOT');
      expect(snapshot).toBeDefined();
      expect((snapshot as { snapshot: Record<string, unknown> }).snapshot).toEqual({ count: 42 });
    });

    it('should emit initial STATE_SNAPSHOT from input.state', async () => {
      const agent = createMockAgent([]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput({
        state: { theme: 'dark', messages: ['should be filtered'] },
      })));

      const snapshots = events.filter(e => e.type === 'STATE_SNAPSHOT');
      expect(snapshots).toHaveLength(1);
      expect((snapshots[0] as { snapshot: Record<string, unknown> }).snapshot).toEqual({ theme: 'dark' });
    });
  });

  describe('error handling', () => {
    it('should emit RUN_ERROR when agent throws', async () => {
      const mockAgent = {
        model: {} as never,
        systemPrompt: 'Test',
        toolRegistry: { list: () => [], get: () => undefined, add: vi.fn(), remove: vi.fn() },
        stream: vi.fn(async function* () {
          throw new Error('Agent failed');

          yield undefined as never;
        }),
      };

      const adapter = new StrandsAguiAdapter({ agent: mockAgent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput()));

      const error = events.find(e => e.type === 'RUN_ERROR');
      expect(error).toBeDefined();
      expect((error as { message: string }).message).toBe('Agent failed');
      expect((error as { code: string }).code).toBe('STRANDS_ERROR');
    });
  });

  describe('run lifecycle', () => {
    it('should always start with RUN_STARTED and end with RUN_FINISHED', async () => {
      const agent = createMockAgent([]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput()));

      expect(events[0]!.type).toBe('RUN_STARTED');
      expect(events.at(-1)!.type).toBe('RUN_FINISHED');
    });

    it('should include threadId and runId in lifecycle events', async () => {
      const agent = createMockAgent([]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput({
        threadId: 'my-thread',
        runId: 'my-run',
      })));

      expect(events[0]).toHaveProperty('threadId', 'my-thread');
      expect(events[0]).toHaveProperty('runId', 'my-run');
      expect(events.at(-1)).toHaveProperty('threadId', 'my-thread');
      expect(events.at(-1)).toHaveProperty('runId', 'my-run');
    });
  });

  describe('frontend tool halt', () => {
    it('should halt event stream after frontend tool call', async () => {
      const agent = createMockAgent([
        toolUseStartEvent('frontend_action', 'tu_1'),
        toolUseInputDeltaEvent('{}'),
        contentBlockStopEvent(),
        // These should be consumed but not emitted
        textDeltaEvent('should not appear'),
      ]);

      const adapter = new StrandsAguiAdapter({ agent: agent as never, name: 'test' });
      const events = await collectEvents(adapter.run(baseInput({
        tools: [{ name: 'frontend_action', description: 'A frontend tool', parameters: {} }],
      })));

      const textContents = events.filter(e => e.type === 'TEXT_MESSAGE_CONTENT');
      expect(textContents).toHaveLength(0);

      // But tool call events should have been emitted
      expect(events.find(e => e.type === 'TOOL_CALL_START')).toBeDefined();
      expect(events.find(e => e.type === 'TOOL_CALL_END')).toBeDefined();
    });
  });
});
