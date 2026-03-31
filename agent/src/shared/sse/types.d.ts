import type { AgentStreamEvent } from '@strands-agents/sdk';

export type TextDeltaSSE = {
  type: 'text-delta';
  delta: string;
};

export type ToolStartSSE = {
  type: 'tool-start';
  name: string;
  toolUseId: string;
};

export type ToolInputDeltaSSE = {
  type: 'tool-input-delta';
  toolUseId: string;
  delta: string;
};

export type ToolResultSSE = {
  type: 'tool-result';
  name: string;
  toolUseId: string;
  result: unknown;
};

export type ReasoningDeltaSSE = {
  type: 'reasoning-delta';
  delta: string;
};

export type ErrorSSE = {
  type: 'error';
  message: string;
};

export type ChatSSEEvent
  = | TextDeltaSSE
    | ToolStartSSE
    | ToolInputDeltaSSE
    | ToolResultSSE
    | ReasoningDeltaSSE
    | ErrorSSE;

export type RawStreamEvent
  = | AgentStreamEvent
    | { type: 'error'; message: string };
