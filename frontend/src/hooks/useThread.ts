import { useCallback, useMemo, useState } from 'react';

import { AGENTS, DEFAULT_AGENT_ID, isAgentId, type AgentId } from '../lib/agents';
import { createThreadStore, type ThreadStoreConfig } from '../lib/thread-store';

export function useThread(config?: ThreadStoreConfig) {
  const store = useMemo(() => createThreadStore(config), []);

  const [threadId, setThreadIdState] = useState(() => store.getThreadId());
  const [actorId, setActorIdState] = useState(() => store.getActorId());
  const [agentId, setAgentIdState] = useState<AgentId>(() => {
    const stored = store.getAgentId();
    return stored && isAgentId(stored) ? stored : DEFAULT_AGENT_ID;
  });

  const setThreadId = useCallback((id: string) => {
    store.setThreadId(id);
    setThreadIdState(id);
  }, [store]);

  const setActorId = useCallback((id: string) => {
    store.setActorId(id);
    setActorIdState(id);
    // Changing identity must start a new conversation — the AGUI adapter caches
    // one agent (and thus one memory session manager with a pinned actorId) per
    // threadId. Rotating threadId forces the provider to remount and the adapter
    // to rebuild the plugin with the new actorId.
    const newThreadId = crypto.randomUUID();
    store.setThreadId(newThreadId);
    setThreadIdState(newThreadId);
  }, [store]);

  const setAgentId = useCallback((id: AgentId) => {
    store.setAgentId(id);
    setAgentIdState(id);
    // Same rationale as setActorId: CopilotKitProvider keys off threadId, so
    // rotating it remounts the provider + popup with the new agentId bound.
    const newThreadId = crypto.randomUUID();
    store.setThreadId(newThreadId);
    setThreadIdState(newThreadId);
  }, [store]);

  const newThread = useCallback(() => {
    store.clear();
    const id = crypto.randomUUID();
    store.setThreadId(id);
    setThreadIdState(id);
    // actorId + agentId stay — same user, same agent, new conversation.
  }, [store]);

  const agent = AGENTS[agentId];

  return { threadId, setThreadId, actorId, setActorId, agentId, agent, setAgentId, newThread };
}
