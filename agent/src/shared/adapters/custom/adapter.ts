import type { Agent, AgentStreamEvent } from '@strands-agents/sdk';

import type { CreateAgentOptions } from '../../../agents/types.js';
import type { ChatSSEEvent } from '../../sse/types.js';
import type { StrandsAdapter } from '../types.js';

import type { ChatRequest } from './schema.js';
import { AgentCoreMemorySessionManager } from '../../memory/index.js';
import { convertChatMessagesToStrandsMessages } from '../converter.js';

type CustomAdapterOptions = {
  createAgent: (options?: CreateAgentOptions) => Agent;
  memoryId?: string;
  memoryRegion?: string;
};

export class CustomAdapter implements StrandsAdapter<ChatRequest, ChatSSEEvent> {
  private readonly _createAgent: (options?: CreateAgentOptions) => Agent;
  private readonly _agentsByThread = new Map<string, Agent>();
  private readonly _memoryId?: string;
  private readonly _memoryRegion?: string;

  constructor(options: CustomAdapterOptions) {
    this._createAgent = options.createAgent;
    this._memoryId = options.memoryId;
    this._memoryRegion = options.memoryRegion;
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
        const plugins = this._memoryId
          ? [new AgentCoreMemorySessionManager(
              {
                memoryId: this._memoryId,
                // TODO: replace with authenticated user identity (e.g. Cognito identityId)
                // when auth is implemented. Using threadId as actorId isolates LTM per-thread
                // to prevent cross-user memory leakage.
                actorId: input.threadId,
                sessionId: input.threadId,
              },
              {
                region: this._memoryRegion ?? process.env.AWS_REGION ?? 'us-east-1',
              },
            )]
          : undefined;
        agent = this._createAgent({ plugins });
        this._agentsByThread.set(input.threadId, agent);
      }
      return agent;
    }

    const priorMessages = input.messages.slice(0, input.messages.lastIndexOf(lastUserMessage));
    return this._createAgent({
      messages: priorMessages.length > 0 ? convertChatMessagesToStrandsMessages(priorMessages) : undefined,
    });
  }
}
