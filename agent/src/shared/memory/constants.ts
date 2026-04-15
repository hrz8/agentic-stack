export const STATE_TYPES = {
  SESSION: 'SESSION',
  AGENT: 'AGENT',
  MESSAGE: 'MESSAGE',
} as const;

export const AGENTCORE_ROLES = {
  USER: 'USER',
  ASSISTANT: 'ASSISTANT',
} as const;

export const STATE_TYPE_KEY = 'stateType';
export const AGENT_ID_KEY = 'agentId';
export const MAX_METADATA_KEYS = 15;
export const RESERVED_METADATA_KEYS = new Set([STATE_TYPE_KEY, AGENT_ID_KEY]);
export const MAX_CONVERSATIONAL_PAYLOAD_LENGTH = 100_000;
export const MAX_FETCH_ALL_RESULTS = 10_000;
