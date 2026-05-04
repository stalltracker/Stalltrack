import { useState, useEffect, useCallback } from 'react';
import { getPendingCount, flushPendingSales } from '../lib/offline.js';

export function usePendingSync() {
  const [pendingCount, setPendingCount] = useState(0);

  const refresh = useCallback(async () => {
    setPendingCount(await getPendingCount());
  }, []);

  useEffect(() => {
    refresh();

    const handleOnline = async () => {
      const flushed = await flushPendingSales();
      if (flushed > 0) await refresh();
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [refresh]);

  return { pendingCount, refresh };
}
