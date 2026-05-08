// Agent registry — keeps UI strings (titles, welcome messages, suggestions)
// co-located with the agent key the backend expects. Adding a new agent is a
// matter of appending an entry here and (if needed) wiring new frontend tool
// renderers.

export type AgentSuggestion = {
  title: string;
  message: string;
};

export type AgentDefinition = {
  /** Must match the key registered in backend/src/servers/http/express.ts. */
  agentId: string;
  /** Short human label for the selector. */
  label: string;
  /** Title shown at the top of the chat popup. */
  modalHeaderTitle: string;
  /** First message the assistant shows on an empty thread. */
  welcomeMessageText: string;
  suggestions: AgentSuggestion[];
};

export const AGENTS = {
  demoWeatherAgent: {
    agentId: 'demoWeatherAgent',
    label: 'Weather',
    modalHeaderTitle: 'Weather Assistant',
    welcomeMessageText: 'Hi! Ask me anything, or check the weather for any city.',
    suggestions: [
      { title: 'Check weather', message: 'What is the weather in Kuala Lumpur?' },
      { title: 'Convert temperature', message: 'Convert 30 celsius to fahrenheit' },
      { title: 'Say hello', message: 'Hi, what can you help me with?' },
    ],
  },
  mabBookingAgent: {
    agentId: 'mabBookingAgent',
    label: 'MAB Booking',
    modalHeaderTitle: 'MAB Booking Assistant',
    welcomeMessageText: 'Hi! I can help you book a Malaysia Airlines flight or check in for an existing booking. What would you like to do?',
    suggestions: [
      { title: 'Book a flight', message: 'I want to book a one-way flight from KUL to SIN on tomorrow for 1 adult in economy.' },
      { title: 'Check in', message: 'I want to check in for my booking. My PNR is DY9YIA, last name NURF.' },
      { title: 'Say hello', message: 'Hi, what can you help me with?' },
    ],
  },
} as const satisfies Record<string, AgentDefinition>;

export type AgentId = keyof typeof AGENTS;

export const AGENT_IDS = Object.keys(AGENTS) as AgentId[];

export const DEFAULT_AGENT_ID: AgentId = 'demoWeatherAgent';

export function isAgentId(value: string): value is AgentId {
  return value in AGENTS;
}

export function getAgent(id: string): AgentDefinition {
  return isAgentId(id) ? AGENTS[id] : AGENTS[DEFAULT_AGENT_ID];
}
