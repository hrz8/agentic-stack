import type { Message } from '@ag-ui/core';

import { describe, expect, it } from 'vitest';
import { convertAgUiMessagesToStrandsMessage, extractLatestUserMessage } from '../converter.js';

// Helper to create test messages without requiring all fields
function msg(data: { role: string; content?: string; toolCalls?: unknown[]; toolCallId?: string }): Message {
  return { id: `msg-${Math.random().toString(36).slice(2, 8)}`, ...data } as Message;
}

describe('convertAgUiMessagesToStrands', () => {
  it('should convert a user message with string content', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({ role: 'user', content: 'Hello world' }),
    ]);
    expect(result).toEqual([
      { role: 'user', content: [{ text: 'Hello world' }] },
    ]);
  });

  it('should convert an assistant message without tool calls', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({ role: 'assistant', content: 'Hi there' }),
    ]);
    expect(result).toEqual([
      { role: 'assistant', content: [{ text: 'Hi there' }] },
    ]);
  });

  it('should convert an assistant message with tool calls', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({
        role: 'assistant',
        content: '',
        toolCalls: [{
          id: 'tc_1',
          type: 'function',
          function: { name: 'get_weather', arguments: '{"city":"Tokyo"}' },
        }],
      }),
    ]);
    expect(result).toEqual([{
      role: 'assistant',
      content: [{
        toolUse: {
          name: 'get_weather',
          toolUseId: 'tc_1',
          input: { city: 'Tokyo' },
        },
      }],
    }]);
  });

  it('should convert a tool message linked to a preceding assistant tool call', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({
        role: 'assistant',
        content: '',
        toolCalls: [{
          id: 'tc_1',
          type: 'function',
          function: { name: 'get_weather', arguments: '{}' },
        }],
      }),
      msg({
        role: 'tool',
        content: '{"temp":25}',
        toolCallId: 'tc_1',
      }),
    ]);
    expect(result).toHaveLength(2);
    expect(result[1]).toEqual({
      role: 'user',
      content: [{
        toolResult: {
          toolUseId: 'tc_1',
          status: 'success',
          content: [{ text: '{"temp":25}' }],
        },
      }],
    });
  });

  it('should drop orphan tool messages without a preceding assistant tool call', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({ role: 'user', content: 'hello' }),
      msg({ role: 'tool', content: 'result', toolCallId: 'orphan_id' }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ role: 'user', content: [{ text: 'hello' }] });
  });

  it('should drop tool messages with mismatched tool_call_id', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({
        role: 'assistant',
        content: '',
        toolCalls: [{
          id: 'tc_1',
          type: 'function',
          function: { name: 'tool_a', arguments: '{}' },
        }],
      }),
      msg({ role: 'tool', content: 'result', toolCallId: 'wrong_id' }),
    ]);
    expect(result).toHaveLength(1);
  });

  it('should map system/developer roles to user', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({ role: 'system', content: 'You are helpful' }),
      msg({ role: 'developer', content: 'Debug mode' }),
    ]);
    expect(result[0]!.role).toBe('user');
    expect(result[1]!.role).toBe('user');
  });

  it('should handle a multi-turn conversation', () => {
    const result = convertAgUiMessagesToStrandsMessage([
      msg({ role: 'user', content: 'Weather in Tokyo?' }),
      msg({
        role: 'assistant',
        content: '',
        toolCalls: [{
          id: 'tc_1',
          type: 'function',
          function: { name: 'get_location', arguments: '{"query":"Tokyo"}' },
        }],
      }),
      msg({ role: 'tool', content: '{"lat":35.6}', toolCallId: 'tc_1' }),
      msg({ role: 'assistant', content: 'The weather in Tokyo is sunny.' }),
    ]);
    expect(result).toHaveLength(4);
    expect(result[0]!.role).toBe('user');
    expect(result[1]!.role).toBe('assistant');
    expect(result[2]!.role).toBe('user');
    expect(result[3]!.role).toBe('assistant');
  });
});

describe('extractLatestUserMessage', () => {
  it('should return the last user message', () => {
    expect(extractLatestUserMessage([
      msg({ role: 'user', content: 'first' }),
      msg({ role: 'assistant', content: 'response' }),
      msg({ role: 'user', content: 'second' }),
    ])).toBe('second');
  });

  it('should return the last tool message if no user message after it', () => {
    expect(extractLatestUserMessage([
      msg({ role: 'user', content: 'hello' }),
      msg({ role: 'tool', content: 'tool result', toolCallId: 'tc_1' }),
    ])).toBe('tool result');
  });

  it('should return Hello as fallback', () => {
    expect(extractLatestUserMessage([
      msg({ role: 'assistant', content: 'response' }),
    ])).toBe('Hello');
  });

  it('should return Hello for empty messages', () => {
    expect(extractLatestUserMessage([])).toBe('Hello');
  });
});
