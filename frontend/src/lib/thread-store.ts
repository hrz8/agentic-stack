/**
 * Thread ID persistence — framework-agnostic.
 *
 * Designed to work in:
 * - Standalone React app (localStorage)
 * - Embeddable JS widget on client sites (namespaced localStorage)
 * - Future: iframe-based widget (postMessage bridge)
 *
 * Usage:
 *   const store = createThreadStore({ namespace: 'twai' });
 *   store.getThreadId();              // read or generate
 *   store.setThreadId('abc');         // persist
 *   store.clear();                    // reset
 */

export type ThreadStore = {
  getThreadId: () => string;
  setThreadId: (id: string) => void;
  clear: () => void;
};

export type ThreadStoreConfig = {
  /** Namespace prefix for storage keys. Prevents collisions on client sites. */
  namespace?: string;
  /** Custom storage backend. Defaults to localStorage. */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
};

export function createThreadStore(config: ThreadStoreConfig = {}): ThreadStore {
  const { namespace = 'twai', storage = globalThis.localStorage } = config;
  const key = `${namespace}:threadId`;

  return {
    getThreadId() {
      let id = storage.getItem(key);
      if (!id) {
        id = crypto.randomUUID();
        storage.setItem(key, id);
      }
      return id;
    },

    setThreadId(id: string) {
      storage.setItem(key, id);
    },

    clear() {
      storage.removeItem(key);
    },
  };
}
