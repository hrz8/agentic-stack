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
