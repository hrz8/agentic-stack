import type { Event as MemoryEvent, PayloadType } from '@aws-sdk/client-bedrock-agentcore';
import type { ContentBlock, MessageData, Role } from '@strands-agents/sdk';
import type { AgentCoreRole } from './types.js';

import { Message } from '@strands-agents/sdk';

import { AGENTCORE_ROLES, MAX_CONVERSATIONAL_PAYLOAD_LENGTH } from './constants.js';

export type ConversationalPayload = {
  text: string;
  role: AgentCoreRole;
};

const STRANDS_TO_AGENTCORE_ROLE: Record<Role, AgentCoreRole> = {
  user: AGENTCORE_ROLES.USER,
  assistant: AGENTCORE_ROLES.ASSISTANT,
};

/**
 * Convert a Strands Message to AgentCore Memory payloads.
 *
 * For text-only messages, extracts text and maps the role.
 * For messages containing tool blocks, serializes the full MessageData as a blob
 * so the complete structure (including toolUse/toolResult) is preserved.
 */
export function messageToPayloads(message: Message): { conversational?: ConversationalPayload; blob?: string }[] {
  const hasToolBlocks = message.content.some(
    block => block.type === 'toolUseBlock' || block.type === 'toolResultBlock',
  );

  if (hasToolBlocks) {
    // Serialize full message as blob to preserve tool context
    const serialized = JSON.stringify(message.toJSON());
    return [{ blob: serialized }];
  }

  const text = extractTextFromContent(message.content);
  if (!text) {
    return [];
  }

  const role = STRANDS_TO_AGENTCORE_ROLE[message.role];

  if (exceedsConversationalLimit(text)) {
    // Too large for conversational payload — store as blob
    const serialized = JSON.stringify(message.toJSON());
    return [{ blob: serialized }];
  }

  return [{ conversational: { text, role } }];
}

/**
 * Convert AgentCore Memory events back to Strands Messages.
 *
 * Events from the API are returned newest-first, so we reverse them
 * to get chronological order.
 */
export function eventsToMessages(events: MemoryEvent[]): Message[] {
  const messages: Message[] = [];

  // API returns newest first — reverse for chronological order
  for (const event of [...events].reverse()) {
    if (!event.payload) {
      continue;
    }

    for (const payloadItem of event.payload) {
      const msg = payloadItemToMessage(payloadItem);
      if (msg) {
        messages.push(msg);
      }
    }
  }

  return messages;
}

function payloadItemToMessage(
  payloadItem: PayloadType,
): Message | null {
  if (payloadItem.conversational) {
    const { content, role } = payloadItem.conversational;
    const text = content?.text;
    if (!text || !role) {
      return null;
    }

    const strandsRole = role.toLowerCase() as Role;
    if (strandsRole !== 'user' && strandsRole !== 'assistant') {
      return null;
    }

    return Message.fromMessageData({
      role: strandsRole,
      content: [{ text }],
    });
  }

  if (payloadItem.blob !== undefined) {
    try {
      const blobStr = typeof payloadItem.blob === 'string'
        ? payloadItem.blob
        : JSON.stringify(payloadItem.blob);
      const parsed = JSON.parse(blobStr) as MessageData;

      if (parsed.role && parsed.content) {
        const filteredContent = (parsed.content as Array<Record<string, unknown>>).filter(
          block => !('text' in block) || (block.text as string).trim() !== '',
        );
        if (filteredContent.length === 0) {
          return null;
        }

        return Message.fromMessageData({
          ...parsed,
          content: filteredContent as MessageData['content'],
        });
      }
    } catch {
      // Not a valid MessageData blob — skip
    }
  }

  return null;
}

/**
 * Check if text exceeds the AgentCore conversational payload size limit.
 */
export function exceedsConversationalLimit(text: string): boolean {
  return text.length >= MAX_CONVERSATIONAL_PAYLOAD_LENGTH;
}

/**
 * Extract and concatenate all text from content blocks.
 */
export function extractTextFromContent(content: ContentBlock[]): string {
  return content
    .filter((block): block is ContentBlock & { type: 'textBlock'; text: string } => block.type === 'textBlock')
    .map(block => block.text)
    .join('\n');
}

/**
 * Filter out toolUse and toolResult content blocks from messages.
 * Used when `filterRestoredToolContext` is enabled.
 */
export function filterToolContext(messages: Message[]): Message[] {
  return messages
    .map((msg) => {
      const filtered = msg.content.filter(
        block => block.type !== 'toolUseBlock' && block.type !== 'toolResultBlock',
      );
      if (filtered.length === 0) {
        return null;
      }
      return new Message({ role: msg.role, content: filtered });
    })
    .filter((msg): msg is Message => msg !== null);
}
