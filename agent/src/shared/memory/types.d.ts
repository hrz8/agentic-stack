import type { AGENTCORE_ROLES, STATE_TYPES } from './constants.js';

export type MetadataValue = {
  stringValue: string;
};

export type MetadataMap = Record<string, MetadataValue>;

export type StateType = typeof STATE_TYPES[keyof typeof STATE_TYPES];

export type AgentCoreRole = typeof AGENTCORE_ROLES[keyof typeof AGENTCORE_ROLES];

export type BufferedMessage = {
  sessionId: string;
  payloads: MessagePayload[];
  isBlob: boolean;
  timestamp: Date;
  metadata?: MetadataMap;
};

export type MessagePayload = {
  text: string;
  role: AgentCoreRole;
};
