import type { Agent, MessageData } from '@strands-agents/sdk';

import type { RawStreamEvent } from '../../sse/types.js';
import type { StrandsAdapter } from '../types.js';
import type { RawRequest } from './schema.js';

import { convertChatMessagesToStrandsMessages } from '../converter.js';

type NoopAdapterOptions = {
  createAgent: (messages?: MessageData[]) => Agent;
};

export class NoopAdapter implements StrandsAdapter<RawRequest, RawStreamEvent> {
  private readonly _createAgent: (messages?: MessageData[]) => Agent;
  private readonly _agentsByThread = new Map<string, Agent>();

  constructor(options: NoopAdapterOptions) {
    this._createAgent = options.createAgent;
  }

  async* run(input: RawRequest): AsyncGenerator<RawStreamEvent, void, undefined> {
    const lastUserMessage = [...input.messages].reverse().find(m => m.role === 'user')!;
    const agent = this._resolveAgent(input, lastUserMessage);

    try {
      for await (const event of agent.stream(lastUserMessage.content)) {
        yield event;
      }
    } catch (err) {
      yield { type: 'error' as const, message: err instanceof Error ? err.message : String(err) };
    }
  }

  private _resolveAgent(input: RawRequest, lastUserMessage: RawRequest['messages'][number]): Agent {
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
