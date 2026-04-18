import { useCallback, useMemo, useState } from 'react';

import { createThreadStore, type ThreadStoreConfig } from '../lib/thread-store';

export function useThread(config?: ThreadStoreConfig) {
  const store = useMemo(() => createThreadStore(config), []);

  const [threadId, setThreadIdState] = useState(() => store.getThreadId());
  const [actorId, setActorIdState] = useState(() => store.getActorId());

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

  const newThread = useCallback(() => {
    store.clear();
    const id = crypto.randomUUID();
    store.setThreadId(id);
    setThreadIdState(id);
    // actorId stays — same user, new conversation
  }, [store]);

  return { threadId, setThreadId, actorId, setActorId, newThread };
}
