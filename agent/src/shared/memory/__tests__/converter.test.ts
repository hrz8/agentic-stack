import { Message, TextBlock, ToolResultBlock, ToolUseBlock } from '@strands-agents/sdk';
import { describe, expect, it } from 'vitest';
import {
  eventsToMessages,
  exceedsConversationalLimit,
  extractTextFromContent,
  filterToolContext,
  messageToPayloads,
} from '../converter.js';

describe('messageToPayloads', () => {
  it('should convert user text message', () => {
    const msg = new Message({
      role: 'user',
      content: [new TextBlock('Hello world')],
    });
    const payloads = messageToPayloads(msg);
    expect(payloads).toEqual([
      { conversational: { text: 'Hello world', role: 'USER' } },
    ]);
  });

  it('should convert assistant text message', () => {
    const msg = new Message({
      role: 'assistant',
      content: [new TextBlock('I can help with that')],
    });
    const payloads = messageToPayloads(msg);
    expect(payloads).toEqual([
      { conversational: { text: 'I can help with that', role: 'ASSISTANT' } },
    ]);
  });

  it('should concatenate multiple text blocks', () => {
    const msg = new Message({
      role: 'user',
      content: [new TextBlock('Hello'), new TextBlock('World')],
    });
    const payloads = messageToPayloads(msg);
    expect(payloads).toEqual([
      { conversational: { text: 'Hello\nWorld', role: 'USER' } },
    ]);
  });

  it('should serialize messages with tool blocks as blob', () => {
    const msg = new Message({
      role: 'assistant',
      content: [
        new TextBlock('Let me check'),
        new ToolUseBlock({ name: 'get_weather', toolUseId: 'tu-1', input: { city: 'NYC' } }),
      ],
    });
    const payloads = messageToPayloads(msg);
    expect(payloads).toHaveLength(1);
    expect(payloads[0]?.blob).toBeDefined();
    expect(payloads[0]?.conversational).toBeUndefined();

    // Verify blob contains valid MessageData JSON
    const parsed = JSON.parse(payloads[0]!.blob!);
    expect(parsed.role).toBe('assistant');
    expect(parsed.content).toHaveLength(2);
  });

  it('should return empty array for message with no text content', () => {
    const msg = new Message({
      role: 'user',
      content: [],
    });
    const payloads = messageToPayloads(msg);
    expect(payloads).toEqual([]);
  });
});

describe('eventsToMessages', () => {
  it('should convert conversational events to messages', () => {
    const events = [
      {
        eventId: 'evt-2',
        memoryId: 'm',
        actorId: 'a',
        sessionId: 's',
        eventTimestamp: new Date(),
        payload: [{
          conversational: { content: { text: 'Reply' }, role: 'ASSISTANT' },
        }],
      },
      {
        eventId: 'evt-1',
        memoryId: 'm',
        actorId: 'a',
        sessionId: 's',
        eventTimestamp: new Date(),
        payload: [{
          conversational: { content: { text: 'Hello' }, role: 'USER' },
        }],
      },
    ];

    const messages = eventsToMessages(events as any);
    // Should be reversed to chronological: evt-1 first, evt-2 second
    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe('user');
    expect(messages[1]?.role).toBe('assistant');
  });

  it('should handle blob payloads containing MessageData', () => {
    const messageData = {
      role: 'assistant',
      content: [{ text: 'Blob content' }],
    };
    const events = [{
      eventId: 'evt-1',
      memoryId: 'm',
      actorId: 'a',
      sessionId: 's',
      eventTimestamp: new Date(),
      payload: [{ blob: JSON.stringify(messageData) }],
    }];

    const messages = eventsToMessages(events as any);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.role).toBe('assistant');
  });

  it('should skip events with no payload', () => {
    const events = [{
      eventId: 'evt-1',
      memoryId: 'm',
      actorId: 'a',
      sessionId: 's',
      eventTimestamp: new Date(),
      payload: undefined,
    }];

    const messages = eventsToMessages(events as any);
    expect(messages).toHaveLength(0);
  });

  it('should skip invalid blob payloads', () => {
    const events = [{
      eventId: 'evt-1',
      memoryId: 'm',
      actorId: 'a',
      sessionId: 's',
      eventTimestamp: new Date(),
      payload: [{ blob: 'not-json{{{' }],
    }];

    const messages = eventsToMessages(events as any);
    expect(messages).toHaveLength(0);
  });
});

describe('exceedsConversationalLimit', () => {
  it('should return false for short text', () => {
    expect(exceedsConversationalLimit('hello')).toBe(false);
  });

  it('should return true at the limit', () => {
    const text = 'x'.repeat(100_000);
    expect(exceedsConversationalLimit(text)).toBe(true);
  });

  it('should return false just below limit', () => {
    const text = 'x'.repeat(99_999);
    expect(exceedsConversationalLimit(text)).toBe(false);
  });
});

describe('extractTextFromContent', () => {
  it('should extract text from text blocks', () => {
    const content = [new TextBlock('Hello'), new TextBlock('World')];
    expect(extractTextFromContent(content)).toBe('Hello\nWorld');
  });

  it('should skip non-text blocks', () => {
    const content = [
      new TextBlock('Hello'),
      new ToolUseBlock({ name: 'test', toolUseId: 'tu-1', input: {} }),
    ];
    expect(extractTextFromContent(content)).toBe('Hello');
  });

  it('should return empty string for no text blocks', () => {
    expect(extractTextFromContent([])).toBe('');
  });
});

describe('filterToolContext', () => {
  it('should strip toolUse and toolResult blocks', () => {
    const messages = [
      new Message({
        role: 'assistant',
        content: [
          new TextBlock('Let me check'),
          new ToolUseBlock({ name: 'get_weather', toolUseId: 'tu-1', input: {} }),
        ],
      }),
      new Message({
        role: 'user',
        content: [
          new ToolResultBlock({ toolUseId: 'tu-1', status: 'success', content: [new TextBlock('result')] }),
        ],
      }),
    ];

    const filtered = filterToolContext(messages);
    // First message keeps text, second is entirely tool result → removed
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.content).toHaveLength(1);
    expect(filtered[0]?.content[0]?.type).toBe('textBlock');
  });

  it('should preserve text-only messages unchanged', () => {
    const messages = [
      new Message({ role: 'user', content: [new TextBlock('Hello')] }),
    ];
    const filtered = filterToolContext(messages);
    expect(filtered).toHaveLength(1);
  });
});
