import type { Response } from 'express';

import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import { SSEWriter } from '../writer.js';

// Minimal fake of express.Response — only the surface SSEWriter touches.
// EventEmitter gives us the `.on('close', …)` registration the writer
// needs for self-marking-closed when the client disconnects.
function createMockRes() {
  const ee = new EventEmitter();
  const headers = new Map<string, string>();
  const writes: string[] = [];
  const state = {
    headersFlushed: false,
    ended: false,
  };
  const res = Object.assign(ee, {
    setHeader: (key: string, value: string) => {
      headers.set(key, value);
      return res;
    },
    flushHeaders: () => {
      state.headersFlushed = true;
    },
    write: (chunk: string) => {
      writes.push(chunk);
      return true;
    },
    end: () => {
      state.ended = true;
      return res;
    },
  });
  return { res: res as unknown as Response, headers, writes, state, ee };
}

describe('sseWriter', () => {
  it('does not flush headers until the first write', () => {
    const { res, state } = createMockRes();
    void new SSEWriter(res);
    expect(state.headersFlushed).toBe(false);
  });

  it('flushes SSE headers exactly once on first write', () => {
    const { res, headers, state } = createMockRes();
    const writer = new SSEWriter(res);

    writer.writeEvent({ type: 'hello' });

    expect(state.headersFlushed).toBe(true);
    expect(headers.get('Content-Type')).toBe('text/event-stream');
    expect(headers.get('Cache-Control')).toBe('no-cache');
    expect(headers.get('Connection')).toBe('keep-alive');
    expect(headers.get('X-Accel-Buffering')).toBe('no');

    // Replace setHeader to detect any further calls — there should be none.
    let extraCalls = 0;
    res.setHeader = ((..._args: unknown[]) => {
      extraCalls++;
      return res;
    }) as Response['setHeader'];
    writer.writeEvent({ type: 'second' });
    expect(extraCalls).toBe(0);
  });

  it('serialises objects as `data: <json>\\n\\n`', () => {
    const { res, writes } = createMockRes();
    const writer = new SSEWriter(res);
    writer.writeEvent({ type: 'tick', n: 1 });
    expect(writes).toEqual(['data: {"type":"tick","n":1}\n\n']);
  });

  it('writes raw strings verbatim with the SSE framing', () => {
    const { res, writes } = createMockRes();
    const writer = new SSEWriter(res);
    writer.writeString('already-encoded');
    expect(writes).toEqual(['data: already-encoded\n\n']);
  });

  it('end() flushes (if not yet) and calls res.end', () => {
    const { res, state } = createMockRes();
    const writer = new SSEWriter(res);
    writer.end();
    expect(state.headersFlushed).toBe(true);
    expect(state.ended).toBe(true);
    expect(writer.closed).toBe(true);
  });

  it('end(sentinel) writes the sentinel framed before res.end', () => {
    const { res, writes, state } = createMockRes();
    const writer = new SSEWriter(res);
    writer.writeEvent({ type: 'first' });
    writer.end('[DONE]');
    expect(writes).toEqual([
      'data: {"type":"first"}\n\n',
      'data: [DONE]\n\n',
    ]);
    expect(state.ended).toBe(true);
  });

  it('once closed, subsequent writes and end() are no-ops', () => {
    const { res, writes, state } = createMockRes();
    const writer = new SSEWriter(res);
    writer.end();

    writer.writeEvent({ type: 'late' });
    writer.writeString('also late');
    writer.end();

    // Only the original end's behaviour stands; no extra writes,
    // res.end called once.
    expect(writes).toEqual([]);
    expect(state.ended).toBe(true);
  });

  it('marks itself closed when the underlying response emits "close"', () => {
    const { res, writes, ee } = createMockRes();
    const writer = new SSEWriter(res);
    expect(writer.closed).toBe(false);

    ee.emit('close');
    expect(writer.closed).toBe(true);

    // Writes after the client drops are dropped — the SSE has nowhere to go.
    writer.writeEvent({ type: 'orphan' });
    expect(writes).toEqual([]);
  });
});
