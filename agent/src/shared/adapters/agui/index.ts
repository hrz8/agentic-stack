export { StrandsAguiAdapter } from './adapter.js';
export type { PluginFactory } from './adapter.js';
export { createProxyTool, isProxyTool, syncProxyTools } from './clientProxyTool.js';
export type {
  PredictStateMapping,
  StatePayload,
  StrandsAgentConfig,
  ToolBehavior,
  ToolCallContext,
  ToolResultContext,
} from './config.js';
export { convertAgUiMessagesToStrandsMessage as convertAgUiMessagesToStrands, extractLatestUserMessage } from './converter.js';
export { createAgUiExpressHandler, createAgUiRouter } from './handler.js';
export { RunAgentInputSchema } from './schema.js';

export { EventType } from '@ag-ui/core';
export type {
  Context as AgUiContext,
  AGUIEvent,
  Message as AgUiMessage,
  ToolCall as AgUiToolCall,
  Tool as AgUiToolDefinition,
  CustomEvent,
  MessagesSnapshotEvent,
  RunAgentInput,
  RunErrorEvent,
  RunFinishedEvent,
  RunStartedEvent,
  StateSnapshotEvent,
  TextMessageContentEvent,
  TextMessageEndEvent,
  TextMessageStartEvent,
  ToolCallArgsEvent,
  ToolCallEndEvent,
  ToolCallResultEvent,
  ToolCallStartEvent,
} from '@ag-ui/core';
