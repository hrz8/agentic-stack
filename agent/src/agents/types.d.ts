import type { MessageData, Plugin } from '@strands-agents/sdk';

export type CreateAgentOptions = {
  messages?: MessageData[];
  plugins?: Plugin[];
};
