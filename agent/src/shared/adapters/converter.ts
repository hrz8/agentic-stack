import type { MessageData } from '@strands-agents/sdk';
import type { ChatMessage } from './schema.js';

/**
 * Converts ChatMessage[] to Strands MessageData[] format.
 *
 * ChatMessage: { role: 'user'|'assistant'|'system', content: string }
 * MessageData: { role: 'user'|'assistant', content: [{ text: string }] }
 *
 * System messages are converted to user role (Strands only supports user/assistant).
 */
export function convertChatMessagesToStrandsMessages(messages: ChatMessage[]): MessageData[] {
  return messages.map(msg => ({
    role: msg.role === 'assistant' ? 'assistant' as const : 'user' as const,
    content: [{ text: msg.content }],
  }));
}
