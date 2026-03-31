import type { AGUIEvent } from '@ag-ui/core';
import type { Response } from 'express';

import { describe, expect, it, vi } from 'vitest';
import { SSEWriter } from '../../../sse/index.js';

function createMockResponse() {
  const chunks: string[] = [];
  const res = {
    setHeader: vi.fn(),
    flushHeaders: vi.fn(),
    write: vi.fn((data: string) => { chunks.push(data); }),
    end: vi.fn(),
    on: vi.fn(),
  } as unknown as Response;
  return { res, chunks };
}

describe('sseWriter encodes AG-UI events', () => {
  it('should encode an event as SSE data line', () => {
    const { res, chunks } = createMockResponse();
    const writer = new SSEWriter<AGUIEvent>(res);
    const event = {
      type: 'RUN_STARTED',
      threadId: 'thread-1',
      runId: 'run-1',
    } as AGUIEvent;
    writer.writeEvent(event);
    expect(chunks[0]).toBe(`data: ${JSON.stringify(event)}\n\n`);
  });

  it('should encode text message content event', () => {
    const { res, chunks } = createMockResponse();
    const writer = new SSEWriter<AGUIEvent>(res);
    const event = {
      type: 'TEXT_MESSAGE_CONTENT',
      messageId: 'msg-1',
      delta: 'Hello world',
    } as AGUIEvent;
    writer.writeEvent(event);
    expect(chunks[0]).toContain('"type":"TEXT_MESSAGE_CONTENT"');
    expect(chunks[0]).toContain('"delta":"Hello world"');
    expect(chunks[0]).toMatch(/^data: .+\n\n$/);
  });

  it('should encode tool call events', () => {
    const { res, chunks } = createMockResponse();
    const writer = new SSEWriter<AGUIEvent>(res);
    const event = {
      type: 'TOOL_CALL_START',
      toolCallId: 'tc-1',
      toolCallName: 'get_weather',
      parentMessageId: 'msg-1',
    } as AGUIEvent;
    writer.writeEvent(event);
    const parsed = JSON.parse(chunks[0]!.replace('data: ', '').trim());
    expect(parsed.type).toBe('TOOL_CALL_START');
    expect(parsed.toolCallId).toBe('tc-1');
    expect(parsed.toolCallName).toBe('get_weather');
  });

  it('should handle events with special characters in content', () => {
    const { res, chunks } = createMockResponse();
    const writer = new SSEWriter<AGUIEvent>(res);
    const event = {
      type: 'TEXT_MESSAGE_CONTENT',
      messageId: 'msg-1',
      delta: 'Line 1\nLine 2\ttab',
    } as AGUIEvent;
    writer.writeEvent(event);
    expect(chunks[0]).toMatch(/^data: .+\n\n$/);
    const parsed = JSON.parse(chunks[0]!.replace('data: ', '').trim());
    expect(parsed.delta).toBe('Line 1\nLine 2\ttab');
  });

  it('should encode error events', () => {
    const { res, chunks } = createMockResponse();
    const writer = new SSEWriter<AGUIEvent>(res);
    const event = {
      type: 'RUN_ERROR',
      message: 'Something went wrong',
      code: 'STRANDS_ERROR',
    } as AGUIEvent;
    writer.writeEvent(event);
    const parsed = JSON.parse(chunks[0]!.replace('data: ', '').trim());
    expect(parsed.type).toBe('RUN_ERROR');
    expect(parsed.message).toBe('Something went wrong');
    expect(parsed.code).toBe('STRANDS_ERROR');
  });

  it('should write sentinel on end()', () => {
    const { res, chunks } = createMockResponse();
    const writer = new SSEWriter<AGUIEvent>(res);
    writer.end('[DONE]');
    expect(chunks[0]).toBe('data: [DONE]\n\n');
  });

  it('should end without sentinel when none provided', () => {
    const { res, chunks } = createMockResponse();
    const writer = new SSEWriter<AGUIEvent>(res);
    writer.end();
    expect(chunks).toHaveLength(0);
    expect(res.end).toHaveBeenCalled();
  });
});
