import type { Agent, AgentStreamEvent, MessageData } from '@strands-agents/sdk';

import type { ChatSSEEvent } from '../../sse/types.js';
import type { StrandsAdapter } from '../types.js';
import type { ChatRequest } from './schema.js';

import { convertChatMessagesToStrandsMessages } from '../converter.js';

type CustomAdapterOptions = {
  createAgent: (messages?: MessageData[]) => Agent;
};

export class CustomAdapter implements StrandsAdapter<ChatRequest, ChatSSEEvent> {
  private readonly _createAgent: (messages?: MessageData[]) => Agent;
  private readonly _agentsByThread = new Map<string, Agent>();

  constructor(options: CustomAdapterOptions) {
    this._createAgent = options.createAgent;
  }

  async* run(input: ChatRequest): AsyncGenerator<ChatSSEEvent, void, undefined> {
    const lastUserMessage = [...input.messages].reverse().find(m => m.role === 'user')!;
    const agent = this._resolveAgent(input, lastUserMessage);

    try {
      for await (const event of agent.stream(lastUserMessage.content)) {
        const mapped = this._mapEvent(event);
        if (mapped) {
          yield mapped;
        }
      }
    } catch (err) {
      yield { type: 'error', message: err instanceof Error ? err.message : String(err) };
    }
  }

  private _mapEvent(event: AgentStreamEvent): ChatSSEEvent | null {
    if (event.type === 'modelStreamUpdateEvent') {
      const inner = event.event;
      switch (inner.type) {
        case 'modelContentBlockDeltaEvent': {
          const { delta } = inner;
          if (delta.type === 'textDelta') {
            return { type: 'text-delta', delta: delta.text };
          }
          if (delta.type === 'toolUseInputDelta') {
            return { type: 'tool-input-delta', toolUseId: '', delta: delta.input };
          }
          if (delta.type === 'reasoningContentDelta' && delta.text) {
            return { type: 'reasoning-delta', delta: delta.text };
          }
          return null;
        }
        case 'modelContentBlockStartEvent': {
          if (inner.start?.type === 'toolUseStart') {
            return { type: 'tool-start', name: inner.start.name, toolUseId: inner.start.toolUseId };
          }
          return null;
        }
        default:
          return null;
      }
    }

    if (event.type === 'afterToolCallEvent') {
      return {
        type: 'tool-result',
        name: event.toolUse.name,
        toolUseId: event.toolUse.toolUseId,
        result: event.result,
      };
    }

    return null;
  }

  private _resolveAgent(input: ChatRequest, lastUserMessage: ChatRequest['messages'][number]): Agent {
    if (input.threadId) {
      let agent = this._agentsByThread.get(input.threadId);
      if (!agent) {
        agent = this._createAgent();
        this._agentsByThread.set(input.threadId, agent);
      }
      return agent;
    }

    const priorMessages = input.messages.slice(0, input.messages.lastIndexOf(lastUserMessage));
    return this._createAgent(
      priorMessages.length > 0 ? convertChatMessagesToStrandsMessages(priorMessages) : undefined,
    );
  }
}
