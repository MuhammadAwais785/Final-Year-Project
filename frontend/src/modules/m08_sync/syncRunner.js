import { NativeModules } from 'react-native';
import { getSyncChanges } from '../../api/sync';
import { syncWithRetry } from './syncService';
import { recordSync } from './syncHistory';
import { syncPhase } from './syncResult';

const CRITICAL_PERCENT = 10;
const runtime = NativeModules.SyncRuntime;
export async function lowBattery() {
  if (!runtime) return false;
  return Math.round(await runtime.battery()) <= CRITICAL_PERCENT;
}

function problem(result) {
  const code = result.error?.response?.status;
  if (code === 409) return 'conflict';
  if (code === 403) return 'permission';
  if (code === 400) return 'rejected';
  return code || result.error?.code || result.cancelled || result.error?.message === 'Network Error'
    ? 'connection' : 'local';
}

function validate(children) {
  if (!Array.isArray(children) || children.some((row) => !row?.childId ||
    typeof row.goals !== 'string' || typeof row.progress !== 'string' ||
    typeof row.baseline !== 'string' || !Number.isFinite(Date.parse(row.profile)) ||
    !Number.isInteger(row.consent))) throw new Error('Invalid cloud versions');
  return children;
}

// One version read per concurrent group of siblings. No cache across accounts or retries.
export function createAccountSync(onVersions) {
  let pending;
  function changes() {
    if (!pending) {
      pending = getSyncChanges().then(({ data }) => {
        const rows = validate(data?.children);
        onVersions?.(rows);
        return rows;
      }).finally(() => { pending = null; });
    }
    return pending;
  }

  return async function run([childId], { isActive, ownsChild = isActive, periodic = false, background = false }) {
    let confirmed = 0;
    const conflicts = new Set();
    let paused = false;
    const current = () => !paused && isActive();
    const checkPower = async () => {
      if (await lowBattery()) paused = true;
      if (!current()) throw new Error('Upload paused');
    };
    async function readChanges(id) {
      await checkPower();
      const revisions = (await changes()).find((row) => row.childId === id);
      if (!revisions) throw Object.assign(new Error('Profile unavailable'), { response: { status: 404 } });
      return revisions;
    }
    const result = await syncWithRetry([childId], {
      isActive: current, readChanges, checkPower, periodic,
      ...(background ? { maxRetries: 0 } : {}),
      onConfirmed: (count) => { confirmed += count; },
      onConflict: (field) => conflicts.add(field),
    });
    if (paused) {
      if (confirmed && ownsChild()) {
        await recordSync(childId, { phase: 'partial', confirmed, conflicts: [...conflicts], reason: 'battery' },
          ownsChild).catch(() => {});
      }
      return { battery: true, confirmed };
    }
    if (!ownsChild() || result.skipped || result.unauthorized) return result;
    const phase = syncPhase({ ...result, confirmed });
    if (!result.cancelled || confirmed > 0) {
      await recordSync(childId, {
        phase, confirmed, conflicts: [...conflicts],
        reason: phase === 'done' ? undefined : problem(result),
      }, ownsChild).catch(() => {});
    }
    return { ...result, confirmed };
  };
}
