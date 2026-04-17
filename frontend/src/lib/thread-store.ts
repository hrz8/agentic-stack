/**
 * Thread + actor ID persistence — framework-agnostic.
 *
 * Usage:
 *   const store = createThreadStore({ namespace: 'twai' });
 *   store.getThreadId();
 *   store.getActorId();
 *   store.setActorId('user-123');
 *   store.clear();   // resets thread + actor
 */

export type ThreadStore = {
  getThreadId: () => string;
  setThreadId: (id: string) => void;
  getActorId: () => string;
  setActorId: (id: string) => void;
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
    clear() {
      storage.removeItem(keys.threadId);
      // actorId persists across thread resets — same user, new conversation
    },
  };
}
