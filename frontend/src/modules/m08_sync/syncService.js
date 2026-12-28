import { syncChildConsent } from './consentSync';
import { syncChildDetails } from './profileSync';
import { syncChildSessions } from './progressUpload';
import { checkActive } from './syncGuard';
import { getPendingCount, readSyncMeta } from './pendingSync';
import { isNetworkError } from './syncResult';
import { hasReportHistory } from '../m03_games/reportArchive';

export { toSyncPayload } from './syncPayload';
export { syncChildSessions };

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function syncChildOnboarding(childId, deps) {
  if (!childId) return { syncedOnboarding: false };
  const changed = await syncChildConsent(childId, deps);
  const details = await syncChildDetails(childId, deps);
  return { syncedOnboarding: changed || details.syncedOnboarding };
}

/**
 * Syncs unsynced sessions and onboarding records for all provided child ids.
 */
export async function syncAllChildren(childIds, deps = {}) {
  const ids = Array.from(new Set((childIds || []).filter(Boolean)));
  let totalSynced = 0;
  let skipped = 0;

  for (const childId of ids) {
    checkActive(deps.isActive);
    const revisions = await deps.readChanges?.(childId);
    checkActive(deps.isActive);
    if (revisions && deps.periodic) {
      const meta = await readSyncMeta(childId);
      const { cloud } = meta;
      if (hasReportHistory(meta) && cloud && Object.keys(revisions).every((field) => cloud[field] === revisions[field]) &&
          await getPendingCount(childId) === 0) {
        skipped++;
        continue;
      }
    }
    const onboarding = { ...deps.onboardingDeps, isActive: deps.isActive, revisions,
      checkPower: deps.checkPower, onConfirmed: deps.onConfirmed, onConflict: deps.onConflict };
    if (!deps.sessionsOnly) await syncChildConsent(childId, onboarding);
    const result = await syncChildSessions(childId, deps);
    totalSynced += result.synced || 0;
    if (!deps.sessionsOnly) await syncChildDetails(childId, onboarding);
  }
  return skipped && skipped === ids.length ? { synced: 0, skipped: true } : { synced: totalSynced };
}

function transient(error) {
  const status = error?.response?.status;
  return isNetworkError(error) || ['ECONNABORTED', 'ETIMEDOUT'].includes(error?.code) ||
    status === 408 || status === 429 || (status >= 500 && status < 600);
}

// The signed-in coordinator owns scheduling. Keep retry delays local to this request.
export async function syncWithRetry(childIds, {
  maxRetries = 3, baseDelayMs = 1000, sleep = defaultSleep, onUnauthorized, ...deps
} = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await syncAllChildren(childIds, deps);
    } catch (error) {
      if (deps.isActive && !deps.isActive()) return { synced: 0, cancelled: true };
      if (error?.response?.status === 401) {
        onUnauthorized?.();
        return { synced: 0, unauthorized: true };
      }
      const conflict = error?.response?.status === 409 && deps.readChanges && attempt === 0;
      if (attempt >= maxRetries || (!conflict && !transient(error))) return { synced: 0, failed: true, error };
      await sleep(baseDelayMs * (2 ** attempt));
    }
  }
}
