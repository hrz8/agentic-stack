/**
 * Thread + actor + agent ID persistence — framework-agnostic.
 *
 * Usage:
 *   const store = createThreadStore({ namespace: 'twai' });
 *   store.getThreadId();
 *   store.getActorId();
 *   store.getAgentId();
 *   store.setAgentId('mabbookingAgent');
 *   store.clear();   // resets thread only (actor + agent persist)
 */

export type ThreadStore = {
  getThreadId: () => string;
  setThreadId: (id: string) => void;
  getActorId: () => string;
  setActorId: (id: string) => void;
  getAgentId: () => string | null;
  setAgentId: (id: string) => void;
  clear: () => void;
};

export type ThreadStoreConfig = {
  namespace?: string;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
};

export function createThreadStore(config: ThreadStoreConfig = {}): ThreadStore {
  const { namespace = 'twai', storage = globalThis.localStorage } = config;
  const keys = {
    threadId: `${namespace}:threadId`,
    actorId: `${namespace}:actorId`,
    agentId: `${namespace}:agentId`,
  };

  function getOrGenerate(key: string): string {
    let id = storage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      storage.setItem(key, id);
    }
    return id;
  }

  return {
    getThreadId: () => getOrGenerate(keys.threadId),
    setThreadId: (id: string) => storage.setItem(keys.threadId, id),
    getActorId: () => getOrGenerate(keys.actorId),
    setActorId: (id: string) => storage.setItem(keys.actorId, id),
    // agentId returns null when unset — caller decides the default (no random
    // UUID here because agentIds are a known enum, not a generated identifier).
    getAgentId: () => storage.getItem(keys.agentId),
    setAgentId: (id: string) => storage.setItem(keys.agentId, id),
    clear() {
      storage.removeItem(keys.threadId);
      // actorId + agentId persist across thread resets — same user, same
      // chosen agent, just a new conversation.
    },
  };
}
