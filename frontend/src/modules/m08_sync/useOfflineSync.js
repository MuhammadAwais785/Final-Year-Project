import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { API_URL } from '../../api/client';
import { createSyncScheduler } from './syncScheduler';
import { createAccountSync, lowBattery } from './syncRunner';
import { bindForegroundSync } from './backgroundSync';

export { createSyncScheduler };
const POLL_MS = 60000;

// Prefer native reachability. If a probe is needed, use our public endpoint without account headers.
NetInfo.configure({
  reachabilityUrl: `${API_URL}/health`,
  reachabilityMethod: 'HEAD',
  reachabilityTest: async (response) => response.ok,
});

export default function useOfflineSync(guardianId, childIds, profiles, refreshProfiles) {
  const [statuses, setStatuses] = useState({});
  const account = useRef();
  account.current = { guardianId, profiles, refreshProfiles };
  const scheduler = useMemo(() => {
    if (!guardianId) return null;
    let refreshing = false;
    async function refresh(rows) {
      const latest = account.current;
      if (latest.guardianId !== guardianId || !latest.refreshProfiles || refreshing) return;
      const list = latest.profiles || [];
      if (rows && rows.length === list.length && rows.every((row) =>
        list.some((p) => p._id === row.childId && Date.parse(p.updatedAt) === Date.parse(row.profile)))) return;
      refreshing = true;
      try {
        if (!(await lowBattery()) && account.current.guardianId === guardianId) await latest.refreshProfiles();
      } catch {
        // Keep the cached profiles and retry on the next wake.
      } finally {
        refreshing = false;
      }
    }
    return createSyncScheduler((id, status) => {
      setStatuses((previous) => ({ ...previous, [id]: { ...status, guardianId } }));
    }, createAccountSync(refresh), refresh);
  }, [guardianId]);

  useEffect(() => {
    if (!scheduler) {
      setStatuses({});
      return undefined;
    }
    scheduler.start();
    const detach = bindForegroundSync(scheduler);
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') scheduler.poll();
    }, POLL_MS);
    const unsubscribe = NetInfo.addEventListener(scheduler.network);
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      scheduler.resume();
      NetInfo.refresh().catch(() => {});
    });
    return () => {
      clearInterval(timer);
      detach();
      scheduler.stop();
      unsubscribe();
      app.remove();
    };
  }, [scheduler]);

  useEffect(() => { scheduler?.updateChildren(childIds); }, [scheduler, childIds]);
  const syncChild = useCallback((id, repeat) => scheduler?.run(id, repeat), [scheduler]);
  return { syncChild, statuses };
}
