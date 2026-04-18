import type { PayloadType } from '@aws-sdk/client-bedrock-agentcore';
import type { LocalAgent, Message, Plugin } from '@strands-agents/sdk';
import type { MemoryClientConfig } from './client.js';
import type { AgentCoreMemoryConfig, RetrievalConfig } from './config.js';
import type { BufferedMessage, MetadataMap } from './types.js';

import {
  AfterInvocationEvent,
  BeforeInvocationEvent,
  MessageAddedEvent,
  Message as MessageClass,
  TextBlock,
} from '@strands-agents/sdk';

import { MemoryClient } from './client.js';
import { AgentCoreMemoryConfigSchema } from './config.js';
import {
  AGENTCORE_ROLES,
  MAX_METADATA_KEYS,
  RESERVED_METADATA_KEYS,
  STATE_TYPE_KEY,
  STATE_TYPES,
} from './constants.js';
import {
  eventsToMessages,
  extractTextFromContent,
  filterToolContext,
  messageToPayloads,
} from './converter.js';

const logger = {
  info: (...args: unknown[]) => console.info('[AgentCoreMemory]', ...args),
  warn: (...args: unknown[]) => console.warn('[AgentCoreMemory]', ...args),
  error: (...args: unknown[]) => console.error('[AgentCoreMemory]', ...args),
};

export class AgentCoreMemorySessionManager implements Plugin {
  readonly name = 'agentcore-memory-session-manager';

  private readonly _config: AgentCoreMemoryConfig;
  private readonly _client: MemoryClient;

  // Batching state
  private _messageBuffer: BufferedMessage[] = [];
  private _flushTimer: ReturnType<typeof setInterval> | null = null;
  private _isShutdown = false;

  // Initialization guards — STM restore runs once on first invocation, LTM injection
  // runs once on the first user message (BeforeInvocationEvent fires before the user
  // message is appended to agent.messages, so LTM can't query it there).
  private _initialized = false;
  private _ltmInjected = false;

  // Class-level monotonic timestamp tracking
  private static _lastTimestamp: Date | null = null;

  constructor(
    config: AgentCoreMemoryConfig | Record<string, unknown>,
    clientConfig?: MemoryClientConfig,
  ) {
    this._config = AgentCoreMemoryConfigSchema.parse(config);

    const region = clientConfig?.region ?? process.env.AWS_REGION ?? 'us-east-1';
    this._client = new MemoryClient({ region });

    // Start flush interval timer if configured
    if (this._config.flushIntervalMs) {
      this._flushTimer = setInterval(
        () => { void this._flushMessages(); },
        this._config.flushIntervalMs,
      );
      // Allow Node.js to exit even if timer is running
      this._flushTimer.unref();
    }
  }

  // ---------------------------------------------------------------------------
  // Plugin interface
  // ---------------------------------------------------------------------------

  initAgent(agent: LocalAgent): void {
    // 1. Before first invocation — restore STM history. LTM injection is deferred
    //    to MessageAddedEvent because at this point the incoming user message has
    //    not yet been appended to agent.messages.
    agent.addHook(BeforeInvocationEvent, async () => {
      if (!this._initialized) {
        this._initialized = true;
        await this._restoreStm(agent);
      }
    });

    // 2. On each new message — inject LTM on first user message, then persist.
    agent.addHook(MessageAddedEvent, async (event) => {
      if (
        !this._ltmInjected
        && event.message.role === 'user'
        && this._config.retrievalConfig
      ) {
        this._ltmInjected = true;
        await this._injectLtmContext(agent);
      }
      await this._onMessageAdded(event.message);
    });

    // 3. After invocation — flush any remaining buffered messages
    agent.addHook(AfterInvocationEvent, async () => {
      await this._flushMessages();
    });
  }

  // ---------------------------------------------------------------------------
  // Restore flow — STM load (BeforeInvocationEvent) + LTM inject (first user msg)
  // ---------------------------------------------------------------------------

  private async _restoreStm(agent: LocalAgent): Promise<void> {
    try {
      const events = await this._client.listEvents({
        memoryId: this._config.memoryId,
        actorId: this._config.actorId,
        sessionId: this._config.sessionId,
        includePayloads: true,
      });

      if (events.length === 0) {
        logger.info('No existing conversation history found');
        return;
      }

      let messages = eventsToMessages(events);
      if (this._config.filterRestoredToolContext) {
        messages = filterToolContext(messages);
      }

      // Prepend restored messages before any current messages
      agent.messages.unshift(...messages);
      logger.info(`Restored ${messages.length} messages from STM`);
    } catch (err) {
      logger.error('Failed to restore STM from AgentCore Memory:', err);
      // Non-fatal — agent continues without history
    }
  }

  private async _injectLtmContext(agent: LocalAgent): Promise<void> {
    const retrievalConfig = this._config.retrievalConfig;
    if (!retrievalConfig) {
      return;
    }

    // Find the last user message text for querying
    const lastUserMessage = [...agent.messages].reverse().find(m => m.role === 'user');
    if (!lastUserMessage) {
      return;
    }

    const queryText = extractTextFromContent(lastUserMessage.content);
    if (!queryText) {
      return;
    }

    // Retrieve memories from all configured namespaces in parallel
    const namespaces = Object.entries(retrievalConfig);
    const results = await Promise.allSettled(
      namespaces.map(async ([namespace, config]: [string, RetrievalConfig]) => {
        const query = config.initializationQuery ?? queryText;
        const records = await this._client.retrieveMemoryRecords({
          memoryId: this._config.memoryId,
          namespace,
          searchQuery: query,
          topK: config.topK,
          memoryStrategyId: config.strategyId,
        });

        // Filter by relevance score
        return records.filter(r => (r.score ?? 0) >= config.relevanceScore);
      }),
    );

    // Collect all memory texts
    const memoryTexts: string[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') {
        for (const record of result.value) {
          const text = record.content?.text;
          if (text) {
            memoryTexts.push(text);
          }
        }
      } else {
        logger.warn('Failed to retrieve memories from namespace:', result.reason);
      }
    }

    if (memoryTexts.length === 0) {
      return;
    }

    // Wrap in XML context tag and inject as first message
    const tag = this._config.contextTag;
    const contextText = `<${tag}>\n${memoryTexts.join('\n')}\n</${tag}>`;

    const contextMessage = new MessageClass({
      role: 'user',
      content: [new TextBlock(contextText)],
    });

    // Prepend context message at the very beginning
    agent.messages.unshift(contextMessage);
    logger.info(`Injected LTM context with ${memoryTexts.length} memories`);
  }

  // ---------------------------------------------------------------------------
  // Store flow — save messages as AgentCore Memory events
  // ---------------------------------------------------------------------------

  private async _onMessageAdded(message: Message): Promise<void> {
    if (this._isShutdown) {
      return;
    }

    try {
      const payloads = messageToPayloads(message);
      if (payloads.length === 0) {
        return;
      }

      const isBlob = payloads.some(p => p.blob !== undefined);
      const timestamp = AgentCoreMemorySessionManager._getMonotonicTimestamp();
      const metadata = this._buildMetadata({
        [STATE_TYPE_KEY]: { stringValue: STATE_TYPES.MESSAGE },
      });

      if (this._config.batchSize > 1) {
        this._messageBuffer.push({
          sessionId: this._config.sessionId,
          payloads: payloads.map((p) => {
            if (p.conversational) {
              return { text: p.conversational.text, role: p.conversational.role };
            }
            return { text: p.blob!, role: AGENTCORE_ROLES.USER };
          }),
          isBlob,
          timestamp,
          metadata,
        });

        if (this._messageBuffer.length >= this._config.batchSize) {
          await this._flushMessages();
        }
      } else {
        // Immediate send
        const awsPayloads = payloads.map((p) => {
          if (p.conversational) {
            return {
              conversational: {
                content: { text: p.conversational.text },
                role: p.conversational.role,
              },
            } as PayloadType;
          }
          return { blob: p.blob } as PayloadType;
        });

        await this._client.createEvent({
          memoryId: this._config.memoryId,
          actorId: this._config.actorId,
          sessionId: this._config.sessionId,
          eventTimestamp: timestamp,
          payload: awsPayloads,
          metadata,
        });
      }
    } catch (err) {
      logger.error('Failed to store message:', err);
      // Non-fatal — agent continues
    }
  }

  // ---------------------------------------------------------------------------
  // Batching
  // ---------------------------------------------------------------------------

  private async _flushMessages(): Promise<void> {
    if (this._messageBuffer.length === 0) {
      return;
    }

    const toFlush = this._messageBuffer.splice(0);

    try {
      // Group by sessionId and send one event per group
      const bySession = new Map<string, BufferedMessage[]>();
      for (const msg of toFlush) {
        const existing = bySession.get(msg.sessionId);
        if (existing) {
          existing.push(msg);
        } else {
          bySession.set(msg.sessionId, [msg]);
        }
      }

      const promises = Array.from(bySession.entries(), async ([, messages]) => {
        const awsPayloads: PayloadType[] = [];
        for (const msg of messages) {
          for (const payload of msg.payloads) {
            if (msg.isBlob) {
              awsPayloads.push({ blob: payload.text });
            } else {
              awsPayloads.push({
                conversational: {
                  content: { text: payload.text },
                  role: payload.role,
                },
              });
            }
          }
        }

        const earliest = messages.reduce(
          (min, m) => m.timestamp < min ? m.timestamp : min,
          messages[0]!.timestamp,
        );

        await this._client.createEvent({
          memoryId: this._config.memoryId,
          actorId: this._config.actorId,
          sessionId: this._config.sessionId,
          eventTimestamp: earliest,
          payload: awsPayloads,
          metadata: messages[0]!.metadata,
        });
      });

      await Promise.all(promises);
      logger.info(`Flushed ${toFlush.length} buffered messages`);
    } catch (err) {
      logger.error('Failed to flush buffered messages:', err);
      // Re-queue failed messages at the front
      this._messageBuffer.unshift(...toFlush);
    }
  }

  // ---------------------------------------------------------------------------
  // Metadata
  // ---------------------------------------------------------------------------

  private _buildMetadata(
    internalMetadata?: MetadataMap,
  ): MetadataMap | undefined {
    const merged: MetadataMap = {};

    // 1. Default metadata
    if (this._config.defaultMetadata) {
      Object.assign(merged, this._config.defaultMetadata);
    }

    // 2. Dynamic metadata from provider
    if (this._config.metadataProvider) {
      Object.assign(merged, this._config.metadataProvider());
    }

    // Validate no reserved keys in user metadata
    const userReserved = [...Object.keys(merged)].filter(k => RESERVED_METADATA_KEYS.has(k));
    if (userReserved.length > 0) {
      throw new Error(`Metadata keys [${userReserved.join(', ')}] are reserved for internal use`);
    }

    // 3. Internal metadata (always wins)
    if (internalMetadata) {
      Object.assign(merged, internalMetadata);
    }

    const keyCount = Object.keys(merged).length;
    if (keyCount > MAX_METADATA_KEYS) {
      throw new Error(`Combined metadata has ${keyCount} keys, exceeding maximum of ${MAX_METADATA_KEYS}`);
    }

    return keyCount > 0 ? merged : undefined;
  }

  // ---------------------------------------------------------------------------
  // Monotonic timestamp
  // ---------------------------------------------------------------------------

  /**
   * Get a monotonically increasing timestamp.
   * AWS AgentCore API only supports second-level resolution,
   * so we increment by 1 second when timestamps collide.
   */
  private static _getMonotonicTimestamp(desired?: Date): Date {
    const now = desired ?? new Date();

    if (
      !AgentCoreMemorySessionManager._lastTimestamp
      || now.getTime() > AgentCoreMemorySessionManager._lastTimestamp.getTime() + 1000
    ) {
      AgentCoreMemorySessionManager._lastTimestamp = now;
      return now;
    }

    const next = new Date(AgentCoreMemorySessionManager._lastTimestamp.getTime() + 1000);
    AgentCoreMemorySessionManager._lastTimestamp = next;
    return next;
  }

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  async close(): Promise<void> {
    this._isShutdown = true;

    if (this._flushTimer) {
      clearInterval(this._flushTimer);
      this._flushTimer = null;
    }

    await this._flushMessages();
  }
}
