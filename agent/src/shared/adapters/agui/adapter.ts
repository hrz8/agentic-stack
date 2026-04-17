import type { AGUIEvent, RunAgentInput } from '@ag-ui/core';
import type { Agent, AgentStreamEvent, Model, Plugin, SystemPrompt, ToolList } from '@strands-agents/sdk';
import type { StrandsAgentConfig, ToolCallContext, ToolResultContext } from './config.js';

import { randomUUID } from 'node:crypto';
import { EventType } from '@ag-ui/core';
import { Agent as StrandsAgent } from '@strands-agents/sdk';

import { syncProxyTools } from './clientProxyTool.js';
import { convertAgUiMessagesToStrandsMessage, extractLatestUserMessage } from './converter.js';

type ToolCallEntry = {
  name: string;
  argsStr: string;
  emitted: boolean;
  input: unknown;
};

export type PluginFactory = (threadId: string, forwardedProps?: Record<string, unknown>) => Plugin[];

type StrandsAguiAdapterOptions = {
  agent: Agent;
  name: string;
  description?: string;
  config?: StrandsAgentConfig;
  pluginFactory?: PluginFactory;
};

export class StrandsAguiAdapter {
  private readonly _model: Model;
  private readonly _systemPrompt: SystemPrompt | undefined;
  private readonly _tools: ToolList;
  private readonly _config: StrandsAgentConfig;
  private readonly _templateAgent: Agent;
  private readonly _agentsByThread = new Map<string, Agent>();
  private readonly _proxyToolNamesByThread = new Map<string, Set<string>>();
  private readonly _pluginFactory?: PluginFactory;
  private _templateAgentUsed = false;

  readonly name: string;
  readonly description: string;

  constructor(options: StrandsAguiAdapterOptions) {
    const { agent, name, description, config, pluginFactory } = options;

    this._model = agent.model;
    this._systemPrompt = agent.systemPrompt;
    this._tools = agent.toolRegistry.list();
    this._config = config ?? {};
    this._templateAgent = agent;
    this._pluginFactory = pluginFactory;
    this.name = name;
    this.description = description ?? '';
  }

  async* run(input: RunAgentInput): AsyncGenerator<AGUIEvent, void, undefined> {
    const threadId = input.threadId || 'default';
    const agent = this._getOrCreateAgent(threadId, input.forwardedProps as Record<string, unknown>);

    // Sync frontend proxy tools
    if (input.tools && input.tools.length > 0) {
      const tracked = this._proxyToolNamesByThread.get(threadId) ?? new Set();
      const updated = syncProxyTools(agent, input.tools, tracked);
      this._proxyToolNamesByThread.set(threadId, updated);
    } else if (this._proxyToolNamesByThread.has(threadId)) {
      syncProxyTools(agent, [], this._proxyToolNamesByThread.get(threadId)!);
      this._proxyToolNamesByThread.set(threadId, new Set());
    }

    // Start run
    yield { type: EventType.RUN_STARTED, threadId: input.threadId, runId: input.runId };

    let haltEventStream = false;
    try {
      // Emit initial state snapshot
      if (input.state) {
        const snapshot = Object.fromEntries(
          Object.entries(input.state).filter(([k]) => k !== 'messages'),
        );
        yield { type: EventType.STATE_SNAPSHOT, snapshot };
      }

      // Build frontend tool names set
      const frontendToolNames = new Set<string>();
      if (input.tools) {
        for (const t of input.tools) {
          if (t.name) {
            frontendToolNames.add(t.name);
          }
        }
      }

      // Collect tool call IDs that already have results in the input messages.
      // These were emitted in a previous run — skip re-emitting them.
      const knownToolCallIds = new Set<string>();
      for (const msg of input.messages) {
        if (msg.role === 'tool' && 'toolCallId' in msg && typeof msg.toolCallId === 'string') {
          knownToolCallIds.add(msg.toolCallId);
        }
      }
      // Also collect tool call IDs from assistant messages (already shown to client)
      for (const msg of input.messages) {
        if (msg.role === 'assistant' && 'toolCalls' in msg && Array.isArray(msg.toolCalls)) {
          for (const tc of msg.toolCalls) {
            if (tc.id) {
              knownToolCallIds.add(tc.id);
            }
          }
        }
      }

      // Convert messages and extract user message
      const _strandsMessages = convertAgUiMessagesToStrandsMessage(input.messages);
      let userMessage = extractLatestUserMessage(input.messages);

      // Apply state context builder
      if (this._config.stateContextBuilder) {
        try {
          userMessage = this._config.stateContextBuilder(input, userMessage);
        } catch {
          // Keep original message on failure
        }
      }

      // Stream state machine
      let messageId: string = randomUUID();
      let messageStarted = false;
      const toolCallsSeen = new Map<string, ToolCallEntry>();
      let currentToolUseId: string | null = null;
      let stopTextStreaming = false;

      const stream = agent.stream(userMessage);

      for await (const event of stream) {
        if (haltEventStream) {
          continue;
        }

        yield* this._processEvent(event, {
          input,
          get messageId() { return messageId; },
          frontendToolNames,
          knownToolCallIds,
          toolCallsSeen,
          currentToolUseId,
          messageStarted,
          stopTextStreaming,
          haltEventStream,
          set(updates) {
            if (updates.messageStarted !== undefined) {
              messageStarted = updates.messageStarted;
            }
            if (updates.messageId !== undefined) {
              messageId = updates.messageId;
            }
            if (updates.currentToolUseId !== undefined) {
              currentToolUseId = updates.currentToolUseId;
            }
            if (updates.stopTextStreaming !== undefined) {
              stopTextStreaming = updates.stopTextStreaming;
            }
            if (updates.haltEventStream !== undefined) {
              haltEventStream = updates.haltEventStream;
            }
          },
        });
      }

      // End text message if started
      if (messageStarted) {
        yield { type: EventType.TEXT_MESSAGE_END, messageId };
      }

      // Always finish the run — frontend handles keeping HITL actions executing
      yield { type: EventType.RUN_FINISHED, threadId: input.threadId, runId: input.runId };
    } catch (err) {
      yield {
        type: EventType.RUN_ERROR,
        message: err instanceof Error ? err.message : String(err),
        code: 'STRANDS_ERROR',
      };
    }
  }

  private _getOrCreateAgent(threadId: string, forwardedProps?: Record<string, unknown>): Agent {
    let agent = this._agentsByThread.get(threadId);
    if (!agent) {
      if (this._pluginFactory) {
        // When plugins are per-thread (e.g. session manager), always create fresh agents
        // so each thread gets its own plugin instances with the correct sessionId.
        agent = new StrandsAgent({
          model: this._model,
          systemPrompt: this._systemPrompt,
          tools: this._tools,
          plugins: this._pluginFactory(threadId, forwardedProps),
        });
      } else if (!this._templateAgentUsed) {
        // Reuse template agent for the first thread to preserve its configuration
        agent = this._templateAgent;
        this._templateAgentUsed = true;
      } else {
        agent = new StrandsAgent({
          model: this._model,
          systemPrompt: this._systemPrompt,
          tools: this._tools,
        });
      }
      this._agentsByThread.set(threadId, agent);
    }
    return agent;
  }

  private async* _processEvent(
    event: AgentStreamEvent,
    ctx: StreamContext,
  ): AsyncGenerator<AGUIEvent, void, undefined> {
    switch (event.type) {
      case 'modelStreamUpdateEvent':
        yield* this._processModelStreamEvent(event, ctx);
        break;

      case 'toolStreamUpdateEvent':
        yield* this._processToolStreamEvent(event, ctx);
        break;

      case 'toolResultEvent':
        yield* this._processToolResultEvent(event, ctx);
        break;

      // Lifecycle events — ignored
      default:
        break;
    }
  }

  private async* _processModelStreamEvent(
    event: AgentStreamEvent & { type: 'modelStreamUpdateEvent' },
    ctx: StreamContext,
  ): AsyncGenerator<AGUIEvent, void, undefined> {
    const modelEvent = event.event;

    switch (modelEvent.type) {
      case 'modelContentBlockStartEvent': {
        if (modelEvent.start?.type === 'toolUseStart') {
          const { name, toolUseId } = modelEvent.start;
          ctx.toolCallsSeen.set(toolUseId, {
            name,
            argsStr: '',
            emitted: false,
            input: {},
          });
          ctx.set({ currentToolUseId: toolUseId });
        }
        break;
      }

      case 'modelContentBlockDeltaEvent': {
        const { delta } = modelEvent;

        if (delta.type === 'textDelta' && !ctx.stopTextStreaming) {
          if (!ctx.messageStarted) {
            yield { type: EventType.TEXT_MESSAGE_START, messageId: ctx.messageId, role: 'assistant' };
            ctx.set({ messageStarted: true });
          }
          yield { type: EventType.TEXT_MESSAGE_CONTENT, messageId: ctx.messageId, delta: delta.text };
        } else if (delta.type === 'toolUseInputDelta' && ctx.currentToolUseId) {
          const entry = ctx.toolCallsSeen.get(ctx.currentToolUseId);
          if (entry) {
            entry.argsStr += delta.input;
          }
        }
        break;
      }

      case 'modelContentBlockStopEvent': {
        yield* this._emitPendingToolCall(ctx);
        ctx.set({ currentToolUseId: null });
        break;
      }

      default:
        break;
    }
  }

  private async* _emitPendingToolCall(
    ctx: StreamContext,
  ): AsyncGenerator<AGUIEvent, void, undefined> {
    // Find un-emitted tool call
    let pendingId: string | undefined;
    let pendingEntry: ToolCallEntry | undefined;

    for (const [id, entry] of ctx.toolCallsSeen) {
      if (!entry.emitted) {
        pendingId = id;
        pendingEntry = entry;
        break;
      }
    }

    if (!pendingId || !pendingEntry) {
      return;
    }

    pendingEntry.emitted = true;

    // Parse accumulated args
    let parsedInput: unknown = {};
    if (pendingEntry.argsStr) {
      try {
        parsedInput = JSON.parse(pendingEntry.argsStr);
      } catch {
        parsedInput = pendingEntry.argsStr;
      }
    }
    pendingEntry.input = parsedInput;

    const isFrontendTool = ctx.frontendToolNames.has(pendingEntry.name);
    const behavior = this._config.toolBehaviors?.[pendingEntry.name];

    // Apply stateFromArgs hook
    if (behavior?.stateFromArgs) {
      try {
        const callCtx = this._buildToolCallContext(ctx, pendingId, pendingEntry);
        const snapshot = await behavior.stateFromArgs(callCtx);
        if (snapshot) {
          yield { type: EventType.STATE_SNAPSHOT, snapshot };
        }
      } catch {
        // Ignore hook failure
      }
    }

    // Emit predictState custom event
    if (behavior?.predictState && behavior.predictState.length > 0) {
      yield {
        type: EventType.CUSTOM,
        name: 'PredictState',
        value: behavior.predictState.map(m => ({
          state_key: m.stateKey,
          tool: m.tool,
          tool_argument: m.toolArgument,
        })),
      };
    }

    // Skip tool calls that were already emitted in a previous run (client already knows about them)
    if (pendingId && ctx.knownToolCallIds.has(pendingId)) {
      return;
    }

    // Close any open text message before tool call, then generate a fresh messageId
    // for subsequent text (matches Python adapter pattern).
    if (ctx.messageStarted) {
      yield { type: EventType.TEXT_MESSAGE_END, messageId: ctx.messageId };
      ctx.set({ messageStarted: false });
      ctx.set({ messageId: randomUUID() });
    }

    // Frontend tools get a fresh toolCallId to avoid ID conflicts across requests
    const toolCallId = isFrontendTool ? randomUUID() : pendingId;

    // Emit tool call events
    yield { type: EventType.TOOL_CALL_START, toolCallId, toolCallName: pendingEntry.name, parentMessageId: ctx.messageId };

    if (behavior?.argsStreamer) {
      try {
        for await (const chunk of behavior.argsStreamer(this._buildToolCallContext(ctx, pendingId, pendingEntry))) {
          yield { type: EventType.TOOL_CALL_ARGS, toolCallId, delta: chunk };
        }
      } catch {
        yield { type: EventType.TOOL_CALL_ARGS, toolCallId, delta: pendingEntry.argsStr };
      }
    } else {
      yield { type: EventType.TOOL_CALL_ARGS, toolCallId, delta: pendingEntry.argsStr };
    }

    yield { type: EventType.TOOL_CALL_END, toolCallId };

    // Always refresh messageId after a tool call so subsequent TEXT_MESSAGE
    // gets a fresh ID that won't collide with the parentMessageId used above.
    ctx.set({ messageId: randomUUID() });

    if (isFrontendTool && !behavior?.continueAfterFrontendCall) {
      ctx.set({ haltEventStream: true });
    }
  }

  private async* _processToolStreamEvent(
    event: AgentStreamEvent & { type: 'toolStreamUpdateEvent' },
    _ctx: StreamContext,
  ): AsyncGenerator<AGUIEvent, void, undefined> {
    const data = event.event.data as Record<string, unknown> | undefined;
    if (data && typeof data === 'object' && 'state' in data) {
      yield { type: EventType.STATE_SNAPSHOT, snapshot: data.state as Record<string, unknown> };
    }
  }

  private async* _processToolResultEvent(
    event: AgentStreamEvent & { type: 'toolResultEvent' },
    ctx: StreamContext,
  ): AsyncGenerator<AGUIEvent, void, undefined> {
    const { result } = event;
    const toolUseId = result.toolUseId;
    const callEntry = ctx.toolCallsSeen.get(toolUseId);
    const toolName = callEntry?.name;

    // Skip frontend tools
    if (toolName && ctx.frontendToolNames.has(toolName)) {
      return;
    }

    // Extract result content
    let resultData: unknown = null;
    const content = result.content;
    if (Array.isArray(content)) {
      for (const item of content) {
        if (typeof item === 'object' && item !== null && 'text' in item) {
          const text = (item as { text: string }).text;
          try {
            resultData = JSON.parse(text);
          } catch {
            resultData = text;
          }
          break;
        }
        if (typeof item === 'object' && item !== null && 'json' in item) {
          resultData = (item as { json: unknown }).json;
          break;
        }
      }
    }

    yield {
      type: EventType.TOOL_CALL_RESULT,
      toolCallId: toolUseId,
      messageId: randomUUID(),
      content: typeof resultData === 'string' ? resultData : JSON.stringify(resultData),
    };

    const behavior = toolName ? this._config.toolBehaviors?.[toolName] : undefined;

    // Apply stateFromResult hook
    if (behavior?.stateFromResult) {
      try {
        const resultCtx = this._buildToolResultContext(ctx, toolUseId, callEntry, resultData);
        const snapshot = await behavior.stateFromResult(resultCtx);
        if (snapshot) {
          yield { type: EventType.STATE_SNAPSHOT, snapshot };
        }
      } catch {
        // Ignore hook failure
      }
    }

    // Apply customResultHandler
    if (behavior?.customResultHandler) {
      try {
        const resultCtx = this._buildToolResultContext(ctx, toolUseId, callEntry, resultData);
        for await (const customEvent of behavior.customResultHandler(resultCtx)) {
          yield customEvent;
        }
      } catch {
        // Ignore handler failure
      }
    }

    // Stop streaming after result if configured
    if (behavior?.stopStreamingAfterResult) {
      ctx.set({ stopTextStreaming: true });
      if (ctx.messageStarted) {
        yield { type: EventType.TEXT_MESSAGE_END, messageId: ctx.messageId };
        ctx.set({ messageStarted: false });
      }
      ctx.set({ haltEventStream: true });
    }
  }

  private _buildToolCallContext(
    ctx: StreamContext,
    toolUseId: string,
    entry: ToolCallEntry,
  ): ToolCallContext {
    return {
      inputData: ctx.input,
      toolName: entry.name,
      toolUseId,
      toolInput: entry.input,
      argsStr: entry.argsStr,
    };
  }

  private _buildToolResultContext(
    ctx: StreamContext,
    toolUseId: string,
    entry: ToolCallEntry | undefined,
    resultData: unknown,
  ): ToolResultContext {
    return {
      inputData: ctx.input,
      toolName: entry?.name ?? '',
      toolUseId,
      toolInput: entry?.input ?? {},
      argsStr: entry?.argsStr ?? '{}',
      resultData,
      messageId: ctx.messageId,
    };
  }
}

type StreamContext = {
  input: RunAgentInput;
  readonly messageId: string;
  frontendToolNames: Set<string>;
  knownToolCallIds: Set<string>;
  toolCallsSeen: Map<string, ToolCallEntry>;
  currentToolUseId: string | null;
  messageStarted: boolean;
  stopTextStreaming: boolean;
  haltEventStream: boolean;
  set: (updates: Partial<Pick<StreamContext, 'messageStarted' | 'messageId' | 'currentToolUseId' | 'stopTextStreaming' | 'haltEventStream'>>) => void;
};
