import type { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DynamoDbRunner } from '../dynamodb.js';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const { mockSend, mockFinalizeRunEvents, mockCompactEvents } = vi.hoisted(() => ({
  mockSend: vi.fn(),
  mockFinalizeRunEvents: vi.fn(() => [] as any[]),
  mockCompactEvents: vi.fn((events: any[]) => events),
}));

vi.mock('@copilotkit/runtime/v2', () => ({
  AgentRunner: class AgentRunner {},
  finalizeRunEvents: mockFinalizeRunEvents,
}));

vi.mock('@ag-ui/client', () => ({
  compactEvents: mockCompactEvents,
  EventType: { RUN_STARTED: 'RUN_STARTED' },
}));

vi.mock('@aws-sdk/client-dynamodb', () => ({
  DynamoDBClient: class {
    constructor(_opts: any) {}
  },
}));

vi.mock('@aws-sdk/lib-dynamodb', () => ({
  DynamoDBDocumentClient: {
    from: () => ({ send: mockSend }),
  },
  PutCommand: class {
    constructor(public input: unknown) {}
  },
  QueryCommand: class {
    constructor(public input: unknown) {}
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function collectEvents(observable: Observable<any>): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const events: any[] = [];
    observable.subscribe({
      next: e => events.push(e),
      complete: () => resolve(events),
      error: err => reject(err),
    });
  });
}

function createMockAgent(events: any[] = []) {
  return {
    runAgent: vi.fn(async (_input: any, callbacks: any) => {
      for (const event of events) {
        callbacks.onEvent({ event });
      }
      callbacks.onRunStartedEvent?.();
    }),
    abortRun: vi.fn(),
  };
}

function baseInput(overrides: any = {}) {
  return { runId: 'run-1', threadId: 'thread-1', messages: [], ...overrides };
}

/** Simulate a DynamoDB query response for the STATE item. */
function stateResponse(state: { isRunning?: boolean; currentRunId?: string | null } | null = null) {
  return {
    Items: state
      ? [{ isRunning: state.isRunning ?? false, currentRunId: state.currentRunId ?? null }]
      : [],
  };
}

/** Simulate a DynamoDB query response for RUN# items. */
function runsResponse(runs: Array<{ runId: string; events: any[]; createdAt: number }> = []) {
  return {
    Items: runs.map(r => ({
      runId: r.runId,
      events: JSON.stringify(r.events),
      createdAt: r.createdAt,
    })),
  };
}

/**
 * Set up the common DynamoDB mock call sequence for a successful `run()` invocation.
 *
 * Call order inside `run() → runAgent()`:
 *   1. getRunState           (QueryCommand)
 *   2. setRunState(true)     (PutCommand)
 *   3. getHistoricRuns       (QueryCommand)  — collectHistoricMessageIds
 *   4. getHistoricRuns       (QueryCommand)  — getLatestRunId
 *   ...agent executes...
 *   5. storeRun              (PutCommand)    — only if events were emitted
 *   6. setRunState(false)    (PutCommand)
 */
function mockRunSequence(
  opts: {
    historicRuns?: Array<{ runId: string; events: any[]; createdAt: number }>;
    expectStore?: boolean;
  } = {},
) {
  const { historicRuns = [], expectStore = true } = opts;

  mockSend
    .mockResolvedValueOnce(stateResponse(null)) // 1 — getRunState → not running
    .mockResolvedValueOnce({}) // 2 — setRunState(true)
    .mockResolvedValueOnce(runsResponse(historicRuns)) // 3 — collectHistoricMessageIds
    .mockResolvedValueOnce(runsResponse(historicRuns)); // 4 — getLatestRunId

  if (expectStore) {
    mockSend.mockResolvedValueOnce({}); // 5 — storeRun
  }
  mockSend.mockResolvedValueOnce({}); // 6 — setRunState(false)
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('dynamoDbRunner', () => {
  let runner: DynamoDbRunner;

  beforeEach(() => {
    mockSend.mockReset();
    mockFinalizeRunEvents.mockReset().mockReturnValue([]);
    mockCompactEvents.mockReset().mockImplementation((events: any[]) => events);
    runner = new DynamoDbRunner({ tableName: 'test-table', region: 'us-east-1' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -----------------------------------------------------------------------
  // constructor
  // -----------------------------------------------------------------------

  describe('constructor', () => {
    it('should create a runner with the given table name', () => {
      expect(runner).toBeInstanceOf(DynamoDbRunner);
    });
  });

  // -----------------------------------------------------------------------
  // isRunning
  // -----------------------------------------------------------------------

  describe('isRunning', () => {
    it('should return false when no state item exists', async () => {
      mockSend.mockResolvedValueOnce(stateResponse(null));
      expect(await runner.isRunning({ threadId: 'thread-1' })).toBe(false);
    });

    it('should return true when state says running', async () => {
      mockSend.mockResolvedValueOnce(stateResponse({ isRunning: true, currentRunId: 'run-1' }));
      expect(await runner.isRunning({ threadId: 'thread-1' })).toBe(true);
    });

    it('should return false when state says not running', async () => {
      mockSend.mockResolvedValueOnce(stateResponse({ isRunning: false }));
      expect(await runner.isRunning({ threadId: 'thread-1' })).toBe(false);
    });

    it('should query the correct table and key condition', async () => {
      mockSend.mockResolvedValueOnce(stateResponse(null));
      await runner.isRunning({ threadId: 'thread-42' });

      const cmd = mockSend.mock.calls[0]![0];
      expect(cmd.input.TableName).toBe('test-table');
      expect(cmd.input.ExpressionAttributeValues[':tid']).toBe('thread-42');
      expect(cmd.input.ExpressionAttributeValues[':sk']).toBe('STATE');
    });
  });

  // -----------------------------------------------------------------------
  // run
  // -----------------------------------------------------------------------

  describe('run', () => {
    it('should emit agent events through the returned observable', async () => {
      const agentEvents = [
        { type: 'RUN_STARTED', runId: 'run-1' },
        { type: 'TEXT', messageId: 'msg-1', delta: 'hello' },
      ];
      const agent = createMockAgent(agentEvents);
      mockRunSequence();

      const collected = await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      expect(collected).toHaveLength(2);
      expect(collected[0].type).toBe('RUN_STARTED');
      expect(collected[1].type).toBe('TEXT');
      expect(agent.runAgent).toHaveBeenCalledOnce();
    });

    it('should call finalizeRunEvents and append finalization events', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      mockFinalizeRunEvents.mockReturnValue([{ type: 'RUN_FINISHED' }]);
      mockRunSequence();

      const collected = await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      expect(mockFinalizeRunEvents).toHaveBeenCalledOnce();
      expect(collected.at(-1).type).toBe('RUN_FINISHED');
    });

    it('should finalize even when the agent rejects', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockRejectedValue(new Error('boom'));
      mockRunSequence({ expectStore: false });

      await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      expect(mockFinalizeRunEvents).toHaveBeenCalledOnce();
    });

    it('should store the run item with correct keys', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      mockRunSequence();

      await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      // storeRun is the 5th call (index 4)
      const putCmd = mockSend.mock.calls[4]![0];
      expect(putCmd.input.TableName).toBe('test-table');
      expect(putCmd.input.Item.threadId).toBe('thread-1');
      expect(putCmd.input.Item.runId).toBe('run-1');
      expect(putCmd.input.Item.SK).toBe('RUN#run-1');
      expect(typeof putCmd.input.Item.events).toBe('string');
      expect(JSON.parse(putCmd.input.Item.events)).toEqual([{ type: 'TEXT', messageId: 'msg-1' }]);
    });

    it('should not store a run when no events were emitted', async () => {
      const agent = createMockAgent([]); // produces 0 events
      mockRunSequence({ expectStore: false });

      await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      // 5 calls: getRunState, setRunState(true), 2×getHistoricRuns, setRunState(false)
      expect(mockSend).toHaveBeenCalledTimes(5);
    });

    it('should set parentRunId from the latest historic run', async () => {
      const historicRuns = [
        { runId: 'run-prev', events: [{ type: 'TEXT' }], createdAt: 1000 },
      ];
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      mockRunSequence({ historicRuns });

      await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      const putCmd = mockSend.mock.calls[4]![0];
      expect(putCmd.input.Item.parentRunId).toBe('run-prev');
    });

    it('should set parentRunId to null when there are no historic runs', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      mockRunSequence({ historicRuns: [] });

      await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      const putCmd = mockSend.mock.calls[4]![0];
      expect(putCmd.input.Item.parentRunId).toBeNull();
    });

    it('should augment a RUN_STARTED event that has no input', async () => {
      const agent = createMockAgent([{ type: 'RUN_STARTED', runId: 'run-1' }]);
      mockRunSequence();

      const collected = await collectEvents(
        runner.run({
          threadId: 'thread-1',
          agent: agent as any,
          input: baseInput({ messages: [{ id: 'msg-new', content: 'hi' }] }),
        }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input).toBeDefined();
      expect(rs.input.messages).toEqual([{ id: 'msg-new', content: 'hi' }]);
    });

    it('should NOT augment a RUN_STARTED event that already has input', async () => {
      const existingInput = { messages: [{ id: 'original' }] };
      const agent = createMockAgent([
        { type: 'RUN_STARTED', runId: 'run-1', input: existingInput },
      ]);
      mockRunSequence();

      const collected = await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input).toEqual(existingInput);
    });

    it('should filter historic message IDs from augmented RUN_STARTED', async () => {
      const historicRuns = [
        { runId: 'run-0', events: [{ type: 'TEXT', messageId: 'msg-old' }], createdAt: 1000 },
      ];
      const agent = createMockAgent([{ type: 'RUN_STARTED', runId: 'run-1' }]);
      mockRunSequence({ historicRuns });

      const collected = await collectEvents(
        runner.run({
          threadId: 'thread-1',
          agent: agent as any,
          input: baseInput({ messages: [{ id: 'msg-old' }, { id: 'msg-new' }] }),
        }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input.messages).toEqual([{ id: 'msg-new' }]);
    });

    it('should collect historic IDs from RUN_STARTED.input.messages too', async () => {
      const historicRuns = [
        {
          runId: 'run-0',
          events: [
            { type: 'RUN_STARTED', input: { messages: [{ id: 'from-rs' }] } },
          ],
          createdAt: 1000,
        },
      ];
      const agent = createMockAgent([{ type: 'RUN_STARTED', runId: 'run-1' }]);
      mockRunSequence({ historicRuns });

      const collected = await collectEvents(
        runner.run({
          threadId: 'thread-1',
          agent: agent as any,
          input: baseInput({ messages: [{ id: 'from-rs' }, { id: 'brand-new' }] }),
        }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input.messages).toEqual([{ id: 'brand-new' }]);
    });

    it('should call compactEvents when storing the run', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      mockRunSequence();

      mockCompactEvents.mockClear();
      await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      // compactEvents is called in storeRun
      expect(mockCompactEvents).toHaveBeenCalled();
    });
  });

  // -----------------------------------------------------------------------
  // connect
  // -----------------------------------------------------------------------

  describe('connect', () => {
    it('should complete immediately for a thread with no history and no active run', async () => {
      mockSend.mockResolvedValueOnce(runsResponse([]));

      const events = await collectEvents(runner.connect({ threadId: 'thread-1' }));
      expect(events).toHaveLength(0);
    });

    it('should replay historic events from completed runs', async () => {
      const runs = [
        {
          runId: 'run-1',
          events: [
            { type: 'RUN_STARTED', runId: 'run-1' },
            { type: 'TEXT', messageId: 'msg-1' },
          ],
          createdAt: 1000,
        },
      ];
      mockSend.mockResolvedValueOnce(runsResponse(runs));

      const events = await collectEvents(runner.connect({ threadId: 'thread-1' }));

      expect(events).toHaveLength(2);
      expect(events[0].type).toBe('RUN_STARTED');
      expect(events[1].type).toBe('TEXT');
    });

    it('should call compactEvents on historic events before emitting', async () => {
      mockSend.mockResolvedValueOnce(runsResponse([]));
      mockCompactEvents.mockClear();

      await collectEvents(runner.connect({ threadId: 'thread-1' }));

      expect(mockCompactEvents).toHaveBeenCalled();
    });

    it('should sort historic runs by createdAt', async () => {
      const runs = [
        { runId: 'run-2', events: [{ type: 'TEXT', messageId: 'second' }], createdAt: 2000 },
        { runId: 'run-1', events: [{ type: 'TEXT', messageId: 'first' }], createdAt: 1000 },
      ];
      mockSend.mockResolvedValueOnce(runsResponse(runs));

      const events = await collectEvents(runner.connect({ threadId: 'thread-1' }));

      expect(events[0].messageId).toBe('first');
      expect(events[1].messageId).toBe('second');
    });
  });

  // -----------------------------------------------------------------------
  // stop
  // -----------------------------------------------------------------------

  describe('stop', () => {
    it('should return false when there is no active connection', async () => {
      expect(await runner.stop({ threadId: 'thread-1' })).toBe(false);
    });

    it('should abort the agent and return true', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));

      // Set up run mocks — agent will hang
      mockSend
        .mockResolvedValueOnce(stateResponse(null))
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce({}); // setRunState(false) from stop

      runner.run({ threadId: 'thread-stop', agent: agent as any, input: baseInput({ threadId: 'thread-stop' }) });
      await new Promise(r => setTimeout(r, 50));

      const result = await runner.stop({ threadId: 'thread-stop' });
      expect(result).toBe(true);
      expect(agent.abortRun).toHaveBeenCalledOnce();
    });

    it('should return false when stop was already requested', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));

      mockSend
        .mockResolvedValueOnce(stateResponse(null))
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce({}) // first stop
        .mockResolvedValueOnce({}); // (spare)

      runner.run({ threadId: 'thread-dstop', agent: agent as any, input: baseInput({ threadId: 'thread-dstop' }) });
      await new Promise(r => setTimeout(r, 50));

      await runner.stop({ threadId: 'thread-dstop' });
      const result = await runner.stop({ threadId: 'thread-dstop' });
      expect(result).toBe(false);
    });

    it('should return false when abortRun throws', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));
      agent.abortRun.mockImplementation(() => {
        throw new Error('Abort failed');
      });

      mockSend
        .mockResolvedValueOnce(stateResponse(null))
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce({}); // setRunState(false) from stop

      runner.run({ threadId: 'thread-afail', agent: agent as any, input: baseInput({ threadId: 'thread-afail' }) });
      await new Promise(r => setTimeout(r, 50));

      const result = await runner.stop({ threadId: 'thread-afail' });
      expect(result).toBe(false);
    });

    it('should call setRunState(false) via DynamoDB', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));

      mockSend
        .mockResolvedValueOnce(stateResponse(null))
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce(runsResponse([]))
        .mockResolvedValueOnce({}); // setRunState(false) from stop

      runner.run({ threadId: 'thread-sstate', agent: agent as any, input: baseInput({ threadId: 'thread-sstate' }) });
      await new Promise(r => setTimeout(r, 50));

      await runner.stop({ threadId: 'thread-sstate' });

      // The 5th mock call (index 4) should be the PutCommand for setRunState(false)
      const putCmd = mockSend.mock.calls[4]![0];
      expect(putCmd.input.Item.SK).toBe('STATE');
      expect(putCmd.input.Item.isRunning).toBe(false);
    });
  });
});
