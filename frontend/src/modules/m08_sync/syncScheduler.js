import { removeChildData } from '../m01_onboarding/childDataStore';
import { createAccountSync } from './syncRunner';
import { syncPhase } from './syncResult';

// A scheduler lives for one signed-in account. Only the same child's work is coalesced.
export function createSyncScheduler(publish, sync = createAccountSync(), refreshEmpty) {
  const jobs = new Map();
  let children = new Set();
  let online = null;
  let signedIn = true;

  const active = (id) => signedIn && children.has(id);
  const phases = new Map();
  const notify = (id, phase) => {
    if (!active(id)) return;
    phases.set(id, phase);
    publish(id, { phase });
  };

  function run(id, afterActive = false, options = {}) {
    if (!active(id)) return Promise.resolve({ cancelled: true });
    if (online === false) {
      if (phases.get(id) !== 'offline') notify(id, 'offline');
      return Promise.resolve({ offline: true });
    }
    const running = jobs.get(id);
    if (running) {
      // A save can occur after the outgoing payload was built. One additional pass covers all such saves.
      if (afterActive || (!options.periodic && running.periodic)) running.repeat = true;
      return running.promise;
    }

    const job = { repeat: false, periodic: !!options.periodic };
    jobs.set(id, job);
    const ownsChild = () => active(id) && jobs.get(id) === job;
    const isActive = () => ownsChild() && online !== false && (!job.periodic || !options.current || options.current());
    if (!job.periodic) notify(id, 'syncing');
    job.promise = (async () => {
      let result;
      do {
        job.repeat = false;
        result = await sync([id], {
          isActive, ownsChild, periodic: job.periodic, background: job.periodic && options.background,
        });
        if (job.repeat) job.periodic = false;
      } while (job.repeat && isActive() && !result?.unauthorized && !result?.battery);
      if (isActive() && (!result?.skipped || phases.get(id) !== 'done')) notify(id, syncPhase(result));
      return result;
    })().catch((error) => {
      if (isActive()) notify(id, 'failed');
      return { failed: true, error };
    }).finally(() => {
      if (jobs.get(id) === job) jobs.delete(id);
    });
    return job.promise;
  }

  const syncAll = (repeat = false, options = {}) => {
    if (signedIn && !children.size && online !== false && !options.background) refreshEmpty?.();
    return Promise.all([...children].map((id) => {
      // A slow request may still be settling when the connection returns.
      if (repeat && jobs.has(id)) notify(id, 'syncing');
      return run(id, repeat, options);
    }));
  };
  return {
    run,
    start() { signedIn = true; },
    stop() { signedIn = false; children.clear(); jobs.clear(); phases.clear(); online = null; },
    updateChildren(ids) {
      const previous = children;
      children = new Set(ids.filter(Boolean));
      for (const id of previous) {
        if (children.has(id)) continue;
        const running = jobs.get(id);
        jobs.delete(id);
        phases.delete(id);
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
    resume() { return syncAll(); },
    poll(current) { return syncAll(false, { periodic: true, background: !!current, current }); },
  };
}
