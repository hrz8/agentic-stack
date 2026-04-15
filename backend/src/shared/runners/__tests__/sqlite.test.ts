import type { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SqliteRunner } from '../sqlite.js';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const { mockFinalizeRunEvents, mockCompactEvents } = vi.hoisted(() => ({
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

/**
 * In-memory mock of better-sqlite3 so the test doesn't depend on the native
 * addon (which breaks when the Node MODULE_VERSION doesn't match).
 *
 * The mock stores rows in plain Maps keyed by table name and faithfully
 * implements the subset of the API that SqliteRunner actually uses:
 *   - db.exec(sql)          → CREATE TABLE / CREATE INDEX (no-ops here)
 *   - db.prepare(sql).run() → INSERT / INSERT OR REPLACE
 *   - db.prepare(sql).get() → SELECT … LIMIT 1
 *   - db.prepare(sql).all() → SELECT (multiple rows)
 *   - db.close()
 */
vi.mock('better-sqlite3', () => {
  // Each table is an array of row objects.
  type Row = Record<string, unknown>;

  class MockStatement {
    constructor(
      private sql: string,
      private tables: Map<string, Row[]>,
    ) {}

    run(...params: unknown[]) {
      const sql = this.sql.trim();

      // INSERT INTO agent_runs
      if (/INSERT INTO agent_runs/i.test(sql)) {
        const rows = this.tables.get('agent_runs')!;
        rows.push({
          id: rows.length + 1,
          thread_id: params[0],
          run_id: params[1],
          parent_run_id: params[2],
          events: params[3],
          input: params[4],
          created_at: params[5],
        });
        return;
      }

      // INSERT OR REPLACE INTO run_state
      if (/INSERT OR REPLACE INTO run_state/i.test(sql)) {
        const states = this.tables.get('run_state')!;
        const idx = states.findIndex(r => r.thread_id === params[0]);
        const row = {
          thread_id: params[0],
          is_running: params[1],
          current_run_id: params[2],
          updated_at: params[3],
        };
        if (idx >= 0) {
          states[idx] = row;
        } else {
          states.push(row);
        }
      }
    }

    get(...params: unknown[]): Row | undefined {
      const sql = this.sql.trim();

      // SELECT is_running, current_run_id FROM run_state WHERE thread_id = ?
      if (/run_state/i.test(sql) && /SELECT/i.test(sql)) {
        return this.tables.get('run_state')!.find(r => r.thread_id === params[0]);
      }

      // SELECT run_id FROM agent_runs WHERE thread_id = ? ORDER BY created_at DESC LIMIT 1
      if (/agent_runs/i.test(sql) && /LIMIT 1/i.test(sql)) {
        const matching = this.tables
          .get('agent_runs')!
          .filter(r => r.thread_id === params[0])
          .sort((a, b) => (b.created_at as number) - (a.created_at as number));
        return matching[0];
      }

      return undefined;
    }

    all(...params: unknown[]): Row[] {
      // The recursive CTE query — simplified to: return all runs for the thread sorted by created_at
      const rows = this.tables
        .get('agent_runs')!
        .filter(r => r.thread_id === params[0])
        .sort((a, b) => (a.created_at as number) - (b.created_at as number));
      return rows;
    }
  }

  class MockDatabase {
    private tables = new Map<string, Row[]>([
      ['agent_runs', []],
      ['run_state', []],
    ]);

    exec(_sql: string) {
      // Schema creation — tables are already initialised above.
    }

    prepare(sql: string) {
      return new MockStatement(sql, this.tables);
    }

    close() {}
  }

  return { default: MockDatabase };
});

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

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('sqliteRunner', () => {
  let runner: SqliteRunner;

  beforeEach(() => {
    mockFinalizeRunEvents.mockReset().mockReturnValue([]);
    mockCompactEvents.mockReset().mockImplementation((events: any[]) => events);
    runner = new SqliteRunner({ dbPath: ':memory:' });
  });

  afterEach(() => {
    runner?.close();
  });

  // -----------------------------------------------------------------------
  // constructor
  // -----------------------------------------------------------------------

  describe('constructor', () => {
    it('should create a runner backed by an in-memory database', () => {
      expect(runner).toBeInstanceOf(SqliteRunner);
    });
  });

  // -----------------------------------------------------------------------
  // isRunning
  // -----------------------------------------------------------------------

  describe('isRunning', () => {
    it('should return false for an unknown thread', async () => {
      expect(await runner.isRunning({ threadId: 'unknown' })).toBe(false);
    });

    it('should return true while the agent is still executing', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {})); // never resolves

      runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() });
      await vi.waitFor(async () => {
        expect(await runner.isRunning({ threadId: 'thread-1' })).toBe(true);
      });
    });

    it('should return false after the run completes', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      const obs = runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() });
      await collectEvents(obs);

      expect(await runner.isRunning({ threadId: 'thread-1' })).toBe(false);
    });
  });

  // -----------------------------------------------------------------------
  // run
  // -----------------------------------------------------------------------

  describe('run', () => {
    it('should emit the events produced by the agent', async () => {
      const agentEvents = [
        { type: 'RUN_STARTED', runId: 'run-1' },
        { type: 'TEXT', messageId: 'msg-1', delta: 'hello' },
      ];
      const agent = createMockAgent(agentEvents);

      const collected = await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      expect(collected).toHaveLength(2);
      expect(collected[0].type).toBe('RUN_STARTED');
      expect(collected[1].type).toBe('TEXT');
    });

    it('should throw synchronously when the thread is already running', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));

      runner.run({ threadId: 'thread-run-dup', agent: agent as any, input: baseInput({ threadId: 'thread-run-dup' }) });
      await new Promise(r => setTimeout(r, 20));

      expect(() => {
        runner.run({
          threadId: 'thread-run-dup',
          agent: agent as any,
          input: baseInput({ runId: 'run-2', threadId: 'thread-run-dup' }),
        });
      }).toThrow('Thread already running');
    });

    it('should call finalizeRunEvents and append the result', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      mockFinalizeRunEvents.mockReturnValue([{ type: 'RUN_FINISHED' }]);

      const collected = await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      expect(mockFinalizeRunEvents).toHaveBeenCalledOnce();
      expect(collected.at(-1).type).toBe('RUN_FINISHED');
    });

    it('should finalize even when the agent rejects', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockRejectedValue(new Error('boom'));

      await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      expect(mockFinalizeRunEvents).toHaveBeenCalledOnce();
    });

    it('should augment a RUN_STARTED event that has no input', async () => {
      const agent = createMockAgent([{ type: 'RUN_STARTED', runId: 'run-1' }]);
      const input = baseInput({ messages: [{ id: 'msg-new', content: 'hi' }] });

      const collected = await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input).toBeDefined();
      expect(rs.input.messages).toEqual([{ id: 'msg-new', content: 'hi' }]);
    });

    it('should NOT augment a RUN_STARTED event that already has input', async () => {
      const originalInput = { messages: [{ id: 'original' }] };
      const agent = createMockAgent([
        { type: 'RUN_STARTED', runId: 'run-1', input: originalInput },
      ]);

      const collected = await collectEvents(
        runner.run({ threadId: 'thread-1', agent: agent as any, input: baseInput() }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input).toEqual(originalInput);
    });

    it('should filter historic message IDs from augmented RUN_STARTED input', async () => {
      // First run establishes a historic message ID via messageId field
      const agent1 = createMockAgent([{ type: 'TEXT', messageId: 'msg-old', delta: 'old' }]);
      await collectEvents(
        runner.run({
          threadId: 'thread-filter',
          agent: agent1 as any,
          input: baseInput({ threadId: 'thread-filter', messages: [{ id: 'msg-old' }] }),
        }),
      );

      // Second run — msg-old should be filtered from augmented RUN_STARTED
      const agent2 = createMockAgent([{ type: 'RUN_STARTED', runId: 'run-2' }]);
      const collected = await collectEvents(
        runner.run({
          threadId: 'thread-filter',
          agent: agent2 as any,
          input: baseInput({
            runId: 'run-2',
            threadId: 'thread-filter',
            messages: [{ id: 'msg-old' }, { id: 'msg-new' }],
          }),
        }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input.messages).toEqual([{ id: 'msg-new' }]);
    });

    it('should also collect historic IDs from RUN_STARTED.input.messages', async () => {
      // First run has a RUN_STARTED with input.messages
      const agent1 = createMockAgent([
        { type: 'RUN_STARTED', runId: 'run-1', input: { messages: [{ id: 'from-rs' }] } },
      ]);
      await collectEvents(
        runner.run({
          threadId: 'thread-rs-ids',
          agent: agent1 as any,
          input: baseInput({ threadId: 'thread-rs-ids' }),
        }),
      );

      // Second run — from-rs should be historic
      const agent2 = createMockAgent([{ type: 'RUN_STARTED', runId: 'run-2' }]);
      const collected = await collectEvents(
        runner.run({
          threadId: 'thread-rs-ids',
          agent: agent2 as any,
          input: baseInput({
            runId: 'run-2',
            threadId: 'thread-rs-ids',
            messages: [{ id: 'from-rs' }, { id: 'brand-new' }],
          }),
        }),
      );

      const rs = collected.find(e => e.type === 'RUN_STARTED');
      expect(rs.input.messages).toEqual([{ id: 'brand-new' }]);
    });

    it('should persist events so they are visible via connect()', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      await collectEvents(
        runner.run({ threadId: 'thread-persist', agent: agent as any, input: baseInput({ threadId: 'thread-persist' }) }),
      );

      const connected = await collectEvents(runner.connect({ threadId: 'thread-persist' }));
      expect(connected.length).toBeGreaterThan(0);
      expect(connected.some(e => e.messageId === 'msg-1')).toBe(true);
    });

    it('should not store a run when no events were emitted', async () => {
      const agent = createMockAgent([]); // no events
      await collectEvents(
        runner.run({ threadId: 'thread-empty', agent: agent as any, input: baseInput({ threadId: 'thread-empty' }) }),
      );

      const connected = await collectEvents(runner.connect({ threadId: 'thread-empty' }));
      expect(connected).toHaveLength(0);
    });

    it('should chain runs via parentRunId', async () => {
      // Run 1
      const agent1 = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      await collectEvents(
        runner.run({ threadId: 'thread-chain', agent: agent1 as any, input: baseInput({ threadId: 'thread-chain' }) }),
      );

      // Run 2 should see run 1 events on connect
      const agent2 = createMockAgent([{ type: 'TEXT', messageId: 'msg-2' }]);
      await collectEvents(
        runner.run({
          threadId: 'thread-chain',
          agent: agent2 as any,
          input: baseInput({ runId: 'run-2', threadId: 'thread-chain' }),
        }),
      );

      const connected = await collectEvents(runner.connect({ threadId: 'thread-chain' }));
      const ids = connected.filter(e => e.messageId).map(e => e.messageId);
      expect(ids).toContain('msg-1');
      expect(ids).toContain('msg-2');
    });
  });

  // -----------------------------------------------------------------------
  // connect
  // -----------------------------------------------------------------------

  describe('connect', () => {
    it('should complete immediately with no events for an unknown thread', async () => {
      const events = await collectEvents(runner.connect({ threadId: 'no-such-thread' }));
      expect(events).toHaveLength(0);
    });

    it('should replay historic events from completed runs', async () => {
      const agent = createMockAgent([
        { type: 'RUN_STARTED', runId: 'run-1', input: { messages: [] } },
        { type: 'TEXT', messageId: 'msg-1', delta: 'hello' },
      ]);
      await collectEvents(
        runner.run({ threadId: 'thread-replay', agent: agent as any, input: baseInput({ threadId: 'thread-replay' }) }),
      );

      const events = await collectEvents(runner.connect({ threadId: 'thread-replay' }));
      expect(events.length).toBeGreaterThanOrEqual(2);
    });

    it('should call compactEvents on the historic events', async () => {
      const agent = createMockAgent([{ type: 'TEXT', messageId: 'msg-1' }]);
      await collectEvents(
        runner.run({ threadId: 'thread-compact', agent: agent as any, input: baseInput({ threadId: 'thread-compact' }) }),
      );

      mockCompactEvents.mockClear();
      await collectEvents(runner.connect({ threadId: 'thread-compact' }));
      expect(mockCompactEvents).toHaveBeenCalled();
    });

    it('should deduplicate events by messageId when forwarding active connection', async () => {
      // Create a hanging run so there's an active connection
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(async (_input: any, callbacks: any) => {
        callbacks.onEvent({ event: { type: 'TEXT', messageId: 'dup-1', delta: 'a' } });
        // Wait forever
        await new Promise(() => {});
      });

      runner.run({ threadId: 'thread-dedup', agent: agent as any, input: baseInput({ threadId: 'thread-dedup' }) });
      await new Promise(r => setTimeout(r, 30));

      // connect subscribes to the active connection — the same messageId should not be double-emitted
      const observable = runner.connect({ threadId: 'thread-dedup' });

      // Collect events with a timeout since the connection won't complete
      const events = await new Promise<any[]>((resolve) => {
        const collected: any[] = [];
        observable.subscribe({ next: e => collected.push(e) });
        setTimeout(resolve, 50, collected);
      });

      const dupCount = events.filter(e => e.messageId === 'dup-1').length;
      expect(dupCount).toBeLessThanOrEqual(1);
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

      runner.run({ threadId: 'thread-stop', agent: agent as any, input: baseInput({ threadId: 'thread-stop' }) });
      await new Promise(r => setTimeout(r, 20));

      const result = await runner.stop({ threadId: 'thread-stop' });
      expect(result).toBe(true);
      expect(agent.abortRun).toHaveBeenCalledOnce();
    });

    it('should mark the run state as not running', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));

      runner.run({ threadId: 'thread-stop-state', agent: agent as any, input: baseInput({ threadId: 'thread-stop-state' }) });
      await new Promise(r => setTimeout(r, 20));

      await runner.stop({ threadId: 'thread-stop-state' });
      expect(await runner.isRunning({ threadId: 'thread-stop-state' })).toBe(false);
    });

    it('should return false when stop was already requested', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));

      runner.run({ threadId: 'thread-double-stop', agent: agent as any, input: baseInput({ threadId: 'thread-double-stop' }) });
      await new Promise(r => setTimeout(r, 20));

      await runner.stop({ threadId: 'thread-double-stop' });
      expect(await runner.stop({ threadId: 'thread-double-stop' })).toBe(false);
    });

    it('should return false and rollback state when abortRun throws', async () => {
      const agent = createMockAgent();
      agent.runAgent.mockImplementation(() => new Promise(() => {}));
      agent.abortRun.mockImplementation(() => {
        throw new Error('Abort failed');
      });

      runner.run({ threadId: 'thread-abort-fail', agent: agent as any, input: baseInput({ threadId: 'thread-abort-fail' }) });
      await new Promise(r => setTimeout(r, 20));

      const result = await runner.stop({ threadId: 'thread-abort-fail' });
      expect(result).toBe(false);
      // The state should be rolled back to running
      expect(await runner.isRunning({ threadId: 'thread-abort-fail' })).toBe(true);
    });
  });

  // -----------------------------------------------------------------------
  // close
  // -----------------------------------------------------------------------

  describe('close', () => {
    it('should close the database without throwing', () => {
      expect(() => runner.close()).not.toThrow();
    });
  });
});
