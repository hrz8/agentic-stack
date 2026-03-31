import type { Message as AgUiMessage } from '@ag-ui/core';
import type { ContentBlockData, JSONValue, MessageData } from '@strands-agents/sdk';

/**
 * Converts AG-UI messages (OpenAI-style format) to Strands MessageData[].
 *
 * AG-UI uses: role + content string + toolCalls[] + toolCallId
 * Strands uses: role (user|assistant) + ContentBlockData[] (text, toolUse, toolResult)
 *
 * Key rules:
 * - Assistant messages with toolCalls → ToolUseBlock content blocks
 * - Tool messages (role='tool') → user message with ToolResultBlock
 * - Orphan tool messages (no preceding assistant tool_call) are dropped
 */
export function convertAgUiMessagesToStrandsMessage(messages: AgUiMessage[]): MessageData[] {
  const result: MessageData[] = [];
  let expectedToolCallIds = new Set<string>();
  let lastAssistantHadToolCalls = false;

  for (const msg of messages) {
    // Assistant message with tool_calls
    if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      const content: ContentBlockData[] = [];

      // Add text content if present
      if (msg.content) {
        if (typeof msg.content === 'string' && msg.content.length > 0) {
          content.push({ text: msg.content });
        } else if (Array.isArray(msg.content)) {
          for (const item of msg.content) {
            if (typeof item === 'object' && item !== null && 'text' in item) {
              content.push(item as ContentBlockData);
            }
          }
        }
      }

      // Convert tool calls to ToolUseBlock data
      expectedToolCallIds = new Set<string>();
      for (const tc of msg.toolCalls) {
        expectedToolCallIds.add(tc.id);

        let input: JSONValue = {};
        if (typeof tc.function.arguments === 'string' && tc.function.arguments.length > 0) {
          try {
            input = JSON.parse(tc.function.arguments) as JSONValue;
          } catch {
            input = tc.function.arguments;
          }
        }

        content.push({
          toolUse: {
            name: tc.function.name,
            toolUseId: tc.id,
            input,
          },
        });
      }

      lastAssistantHadToolCalls = true;
      result.push({ role: 'assistant', content });
      continue;
    }

    // Tool message — must follow an assistant message with matching tool_call
    if (msg.role === 'tool') {
      if (!lastAssistantHadToolCalls || !msg.toolCallId || !expectedToolCallIds.has(msg.toolCallId)) {
        // Orphan tool message — drop it
        continue;
      }

      const textContent = typeof msg.content === 'string'
        ? msg.content
        : JSON.stringify(msg.content);

      result.push({
        role: 'user',
        content: [{
          toolResult: {
            toolUseId: msg.toolCallId,
            status: 'success' as const,
            content: [{ text: textContent }],
          },
        }],
      });

      expectedToolCallIds.delete(msg.toolCallId);
      if (expectedToolCallIds.size === 0) {
        lastAssistantHadToolCalls = false;
      }
      continue;
    }

    // Regular messages (user, assistant without tool_calls, system, developer)
    const textContent: ContentBlockData[] = typeof msg.content === 'string'
      ? [{ text: msg.content }]
      : [{ text: '' }];

    // Strands only supports 'user' and 'assistant' roles
    const role = msg.role === 'user' || msg.role === 'assistant' ? msg.role : 'user';
    result.push({ role, content: textContent });
    lastAssistantHadToolCalls = false;
  }

  return result;
}

/**
 * Extracts the latest user message text from an AG-UI messages array.
 * Falls back to 'Hello' if no user/tool message found.
 */
export function extractLatestUserMessage(messages: AgUiMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg && (msg.role === 'user' || msg.role === 'tool') && msg.content) {
      return typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
    }
  }
  return 'Hello';
}
