import { syncData } from '../../api/sync';
import * as defaultPlayRewards from '../m03_games/playRewardStore';
import * as defaultSessionStore from '../m03_games/sessionStore';
import * as defaultStressStore from '../m05_vision_ai/stressStore';
import * as defaultBreakStore from '../m07_intervention/breakStore';
import { syncAttention } from './attentionSync';
import { toSyncPayload } from './syncPayload';
import { readPendingProgress } from './pendingSync';
import { checkActive, guardedApi } from './syncGuard';

// Keep attempts with their sessions. The API limits each collection independently.
function nextBatch({ sessions, attempts, stressSummaries, breakEvents, playRewards }) {
  const grouped = new Map();
  for (const attempt of attempts) {
    const id = attempt.sessionClientId;
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(attempt);
  }
  const batch = {
    sessions: [], attempts: [],
    stressSummaries: stressSummaries.slice(0, 500),
    breakEvents: breakEvents.slice(0, 250),
    playRewards: playRewards.slice(0, 250),
  };
  for (const session of sessions.slice(0, 250)) {
    const answers = grouped.get(session.clientId) || [];
    if (answers.length > 2500) throw new Error('Session exceeds the API attempt limit');
    if (batch.attempts.length + answers.length > 2500) break;
    batch.sessions.push(session);
    batch.attempts.push(...answers);
  }
  return batch;
}

// The server returns counts of new rows. Replaying previously accepted IDs can return zero.
function assertAcknowledgement(ack, batch) {
  const valid = (count, rows) => Number.isInteger(count) && count >= 0 && count <= rows.length;
  if (!valid(ack?.synced, batch.sessions) ||
    (batch.attempts.length && !valid(ack.syncedAttempts, batch.attempts)) ||
    (batch.stressSummaries.length && !valid(ack.syncedStressSummaries, batch.stressSummaries)) ||
    (batch.playRewards.length && !valid(ack.syncedPlayRewards, batch.playRewards)) ||
    (batch.breakEvents.length && !valid(ack.syncedBreakEvents, batch.breakEvents))) {
    throw new Error('Missing or invalid sync acknowledgement');
  }
}

export async function syncChildSessions(childId, {
  sessionStore = defaultSessionStore,
  playRewardStore = defaultPlayRewards,
  stressStore = defaultStressStore,
  breakStore = defaultBreakStore,
  postSync = syncData,
  isActive, onConfirmed, checkPower,
} = {}) {
  if (!childId) return { synced: 0, skipped: true };
  const totals = { synced: 0, syncedAttempts: 0, syncedStressSummaries: 0, skipped: true };
  let more;
  let previousBatch;
  do {
    checkActive(isActive);
    const pending = await readPendingProgress(childId, { sessionStore, stressStore, breakStore, playRewardStore });
    const batch = nextBatch(pending);
    const { sessions, stressSummaries, breakEvents, playRewards } = batch;
    if (!sessions.length && !stressSummaries.length && !breakEvents.length && !playRewards.length) break;
    const firstIds = JSON.stringify([sessions[0]?.clientId, stressSummaries[0]?.clientId, breakEvents[0]?.clientId, playRewards[0]?.clientId]);
    if (firstIds === previousBatch) throw new Error('Could not update the local sync queue');
    previousBatch = firstIds;
    more = sessions.length < pending.sessions.length || stressSummaries.length < pending.stressSummaries.length ||
      breakEvents.length < pending.breakEvents.length || playRewards.length < pending.playRewards.length;

    checkActive(isActive);
    await checkPower?.();
    checkActive(isActive);
    const response = await postSync(toSyncPayload(batch));
    checkActive(isActive);
    const ack = response?.data;
    assertAcknowledgement(ack, batch);
    if (sessions.length) {
      await sessionStore.markSynced(childId, sessions.map((item) => item.clientId), isActive);
      checkActive(isActive);
    }
    checkActive(isActive);
    if (stressSummaries.length) {
      await stressStore.markStressSynced(childId, stressSummaries.map((item) => item.clientId));
    }
    checkActive(isActive);
    if (playRewards.length) {
      await playRewardStore.markPlaySynced(childId, playRewards.map((item) => item.clientId));
      totals.syncedPlayRewards = (totals.syncedPlayRewards || 0) + ack.syncedPlayRewards;
    }
    checkActive(isActive);
    if (breakEvents.length) {
      const ids = breakEvents.map((item) => item.clientId);
      const dismissed = breakEvents.filter((item) => item.acknowledgedAt).map((item) => item.clientId);
      if (dismissed.length) await breakStore.markBreaksSynced(childId, ids, dismissed);
      else await breakStore.markBreaksSynced(childId, ids);
      totals.syncedBreakEvents = (totals.syncedBreakEvents || 0) + (ack.syncedBreakEvents ?? 0);
    }
    onConfirmed?.(sessions.length + batch.attempts.length + playRewards.length + stressSummaries.length + breakEvents.length);
    totals.skipped = false;
    totals.synced += ack.synced;
    totals.syncedAttempts += ack.syncedAttempts ?? 0;
    totals.syncedStressSummaries += ack.syncedStressSummaries ?? 0;
  } while (more);
  // Send these separately so a stale camera permission cannot reject a
  // completed speech round. Re-read permission before each bounded batch.
  checkActive(isActive);
  const attentionCount = await syncAttention(childId, guardedApi({ postSync }, isActive, checkPower).postSync, onConfirmed);
  if (attentionCount) {
    totals.skipped = false;
    totals.acknowledgedAttention = attentionCount;
  }
  return totals.skipped ? { synced: 0, skipped: true } : totals;
}
