import type { DemoWeatherConfig } from '../../agents/demo/config/weather.js';
import type { MabBookingConfig } from '../../agents/mab/config/booking.js';

import { demoWeatherConfig } from '../../agents/demo/config/weather.js';
import { mabBookingConfig } from '../../agents/mab/config/booking.js';
import { AGENT_ID } from './common.js';

export type { DemoWeatherConfig } from '../../agents/demo/config/weather.js';
export type { MabBookingConfig } from '../../agents/mab/config/booking.js';
export * from './common.js';

export type AgentConfigByAgentId = {
  'demo/weather': DemoWeatherConfig;
  'mab/booking': MabBookingConfig;
};

export type AgentId = keyof AgentConfigByAgentId;

const REGISTRY = {
  'demo/weather': demoWeatherConfig,
  'mab/booking': mabBookingConfig,
} satisfies { [K in AgentId]: AgentConfigByAgentId[K] | null };

export function getAgentConfig<K extends AgentId>(agentId: K): AgentConfigByAgentId[K] {
  const config = REGISTRY[agentId];
  if (!config) {
    throw new Error(
      `${agentId} config accessed but AGENT_ID='${AGENT_ID}'`,
    );
  }
  return config as AgentConfigByAgentId[K];
}
