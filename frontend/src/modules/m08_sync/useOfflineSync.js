import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { API_URL } from '../../api/client';
import { removeChildData } from '../m01_onboarding/childDataStore';
import { syncWithRetry } from './syncService';
import { syncPhase } from './syncResult';

// Prefer native reachability. If a probe is needed, use our public endpoint without account headers.
NetInfo.configure({
  reachabilityUrl: `${API_URL}/health`,
  reachabilityMethod: 'HEAD',
  reachabilityTest: async (response) => response.ok,
});

// A scheduler lives for one signed-in account. Only the same child's work is coalesced.
export function createSyncScheduler(publish, sync = syncWithRetry) {
  const jobs = new Map();
  let children = new Set();
  let online = null;
  let signedIn = true;

  const active = (id) => signedIn && children.has(id);
  const notify = (id, phase) => {
    if (active(id)) publish(id, { phase });
  };

  function run(id, afterActive = false) {
    if (!active(id)) return Promise.resolve({ cancelled: true });
    if (online === false) {
      notify(id, 'offline');
      return Promise.resolve({ offline: true });
    }
    const running = jobs.get(id);
    if (running) {
      // A save can occur after the outgoing payload was built. One additional pass covers all such saves.
      if (afterActive) running.repeat = true;
      return running.promise;
    }

    const job = { repeat: false };
    jobs.set(id, job);
    const isActive = () => active(id) && online !== false && jobs.get(id) === job;
    notify(id, 'syncing');
    job.promise = (async () => {
      let result;
      do {
        job.repeat = false;
        result = await sync([id], { isActive });
      } while (job.repeat && isActive() && !result?.unauthorized);
      if (isActive()) notify(id, syncPhase(result));
      return result;
    })().catch((error) => {
      if (isActive()) notify(id, 'failed');
      return { failed: true, error };
    }).finally(() => {
      if (jobs.get(id) === job) jobs.delete(id);
    });
    return job.promise;
  }

  const syncAll = (repeat = false) => {
    for (const id of children) {
      // A slow request may still be settling when the connection returns.
      if (repeat && jobs.has(id)) notify(id, 'syncing');
      run(id, repeat);
    }
  };
  return {
    run,
    start() { signedIn = true; },
    stop() { signedIn = false; children.clear(); jobs.clear(); online = null; },
    updateChildren(ids) {
      const previous = children;
      children = new Set(ids.filter(Boolean));
      for (const id of previous) {
        if (children.has(id)) continue;
        const running = jobs.get(id);
        jobs.delete(id);
        // An already-started local restore may settle after the profile was removed.
        running?.promise.then(() => {
          if (!children.has(id)) return removeChildData(id);
        }).catch(() => {});
      }
      for (const id of children) if (!previous.has(id)) run(id);
    },
    network(state) {
      if (!signedIn) return;
      const next = state.isConnected === false || state.isInternetReachable === false ? false :
        state.isConnected === true ? true : null;
      if (next === null || next === online) return;
      const reconnect = online === false && next;
      online = next;
      if (!online || reconnect) syncAll(reconnect);
    },
    resume() { syncAll(); },
  };
}

export default function useOfflineSync(guardianId, childIds) {
  const [statuses, setStatuses] = useState({});
  const scheduler = useMemo(() => {
    if (!guardianId) return null;
    return createSyncScheduler((id, status) => {
      setStatuses((previous) => ({ ...previous, [id]: { ...status, guardianId } }));
    });
  }, [guardianId]);

  useEffect(() => {
    if (!scheduler) {
      setStatuses({});
      return undefined;
    }
    scheduler.start();
    const unsubscribe = NetInfo.addEventListener(scheduler.network);
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      scheduler.resume();
      NetInfo.refresh().catch(() => {});
    });
    return () => {
      scheduler.stop();
      unsubscribe();
      app.remove();
    };
  }, [scheduler]);

  useEffect(() => { scheduler?.updateChildren(childIds); }, [scheduler, childIds]);
  const syncChild = useCallback((id, repeat) => scheduler?.run(id, repeat), [scheduler]);
  return { syncChild, statuses };
}
