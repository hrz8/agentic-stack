import type { AGUIEvent, RunAgentInput } from '@ag-ui/core';

export type StatePayload = Record<string, unknown>;

export type ToolCallContext = {
  inputData: RunAgentInput;
  toolName: string;
  toolUseId: string;
  toolInput: unknown;
  argsStr: string;
};

export type ToolResultContext = ToolCallContext & {
  resultData: unknown;
  messageId: string;
};

export type ArgsStreamer = (ctx: ToolCallContext) => AsyncGenerator<string, void, undefined>;
export type StateFromArgs = (ctx: ToolCallContext) => StatePayload | undefined | Promise<StatePayload | undefined>;
export type StateFromResult = (ctx: ToolResultContext) => StatePayload | undefined | Promise<StatePayload | undefined>;
export type CustomResultHandler = (ctx: ToolResultContext) => AsyncGenerator<AGUIEvent, void, undefined>;
export type StateContextBuilder = (input: RunAgentInput, userMessage: string) => string;

export type PredictStateMapping = {
  stateKey: string;
  tool: string;
  toolArgument: string;
};

export type ToolBehavior = {
  skipMessagesSnapshot?: boolean;
  continueAfterFrontendCall?: boolean;
  stopStreamingAfterResult?: boolean;
  predictState?: PredictStateMapping[];
  argsStreamer?: ArgsStreamer;
  stateFromArgs?: StateFromArgs;
  stateFromResult?: StateFromResult;
  customResultHandler?: CustomResultHandler;
};

export type StrandsAgentConfig = {
  toolBehaviors?: Record<string, ToolBehavior>;
  stateContextBuilder?: StateContextBuilder;
};
