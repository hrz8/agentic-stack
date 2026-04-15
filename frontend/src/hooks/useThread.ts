import { useCallback, useMemo, useState } from 'react';

import { createThreadStore, type ThreadStoreConfig } from '../lib/thread-store';

export function useThread(config?: ThreadStoreConfig) {
  const store = useMemo(() => createThreadStore(config), []);

  const [threadId, setThreadIdState] = useState(() => store.getThreadId());

  const setThreadId = useCallback((id: string) => {
    store.setThreadId(id);
    setThreadIdState(id);
  }, [store]);

  const newThread = useCallback(() => {
    store.clear();
    const id = crypto.randomUUID();
    store.setThreadId(id);
    setThreadIdState(id);
  }, [store]);

  return { threadId, setThreadId, newThread };
}
