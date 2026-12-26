import { useEffect, useState } from 'react';
import { loadCompletedHistory, subscribeToHistory } from './baselineStore';

// Keep an open dashboard up to date when a new screening finishes or sync restores history.
export default function useBaselineHistory(childId) {
  const [data, setData] = useState(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!childId) return undefined;
    let waiting = true;
    const unsubscribe = subscribeToHistory(childId, (history) => {
      waiting = false;
      setData({ childId, history });
    });
    loadCompletedHistory(childId).then((history) => {
      if (waiting) setData({ childId, history });
    }).catch(() => {
      if (waiting) setData({ childId, error: true });
    });
    return () => { waiting = false; unsubscribe(); };
  }, [childId, reload]);

  return {
    ...(data?.childId === childId ? data : {}),
    retry: () => { setData(null); setReload((n) => n + 1); },
  };
}
