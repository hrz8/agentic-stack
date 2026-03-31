import type { ChatMessage } from '../schema.js';

import { describe, expect, it } from 'vitest';
import { convertChatMessagesToStrandsMessages } from '../converter.js';

describe('convertChatMessagesToStrandsMessages', () => {
  it('should convert a user message', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'Hello world' },
    ];
    const result = convertChatMessagesToStrandsMessages(messages);
    expect(result).toEqual([
      { role: 'user', content: [{ text: 'Hello world' }] },
    ]);
  });

  it('should convert an assistant message', () => {
    const messages: ChatMessage[] = [
      { role: 'assistant', content: 'Hi there' },
    ];
    const result = convertChatMessagesToStrandsMessages(messages);
    expect(result).toEqual([
      { role: 'assistant', content: [{ text: 'Hi there' }] },
    ]);
  });

  it('should map system role to user (Strands only supports user/assistant)', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'You are helpful' },
    ];
    const result = convertChatMessagesToStrandsMessages(messages);
    expect(result).toEqual([
      { role: 'user', content: [{ text: 'You are helpful' }] },
    ]);
  });

  it('should convert a multi-turn conversation', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'weather in NYC' },
      { role: 'assistant', content: 'NYC is 72°F and sunny.' },
      { role: 'user', content: 'what about tomorrow?' },
    ];
    const result = convertChatMessagesToStrandsMessages(messages);
    expect(result).toEqual([
      { role: 'user', content: [{ text: 'weather in NYC' }] },
      { role: 'assistant', content: [{ text: 'NYC is 72°F and sunny.' }] },
      { role: 'user', content: [{ text: 'what about tomorrow?' }] },
    ]);
  });

  it('should handle empty messages array', () => {
    const result = convertChatMessagesToStrandsMessages([]);
    expect(result).toEqual([]);
  });

  it('should preserve message order', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'system prompt' },
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'reply' },
      { role: 'user', content: 'second' },
    ];
    const result = convertChatMessagesToStrandsMessages(messages);
    expect(result).toHaveLength(4);
    expect(result[0]!.role).toBe('user'); // system → user
    expect(result[1]!.role).toBe('user');
    expect(result[2]!.role).toBe('assistant');
    expect(result[3]!.role).toBe('user');
  });
});
