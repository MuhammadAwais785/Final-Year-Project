import { getChildGameProgress, getChildGameSessions } from '../../api/games';
import { attemptScore, PROGRESS_HISTORY_VERSION } from '../../../../backend/src/shared/speechScoring';
import {
  getChildAvatar,
  getChildBaselines,
  getChildConsent,
  getChildGoals,
  saveChildAvatar,
  saveChildBaseline,
  saveChildConsent,
  saveChildGoals,
} from '../../api/profiles';
import { syncData } from '../../api/sync';
import { sameGoals } from '../m01_onboarding/goalPlan';
import { canStartNewBaseline } from '../m01_onboarding/baseline';
import * as defaultBaselineStore from '../m01_onboarding/baselineStore';
import * as defaultConsentStore from '../m01_onboarding/consentStore';
import * as defaultGoalsStore from '../m01_onboarding/goalsStore';
import * as defaultAvatarStore from '../m02_avatar/avatarStore';
import * as defaultPlayRewards from '../m03_games/playRewardStore';
import * as defaultRewardStore from '../m03_games/rewardStore';
import * as defaultSessionStore from '../m03_games/sessionStore';
import * as defaultStressStore from '../m05_vision_ai/stressStore';
import * as defaultBreakStore from '../m07_intervention/breakStore';
import { fingerprint as keys, pendingCompletions, readPendingProgress, readSyncMeta, writeSyncMeta } from './pendingSync';
import { isNetworkError } from './syncResult';

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function checkActive(isActive) {
  if (isActive && !isActive()) throw new Error('Sync no longer active');
}

// Recheck after awaits so logout or an account change stops subsequent requests.
function guardedApi(api, isActive) {
  if (!isActive) return api;
  return Object.fromEntries(Object.entries(api).map(([name, call]) => [name, async (...args) => {
    checkActive(isActive);
    const response = await call(...args);
    checkActive(isActive);
    return response;
  }]));
}

/**
 * Strips local-only fields (such as `synced`) so the payload strictly matches
 * the backend BR-20 / BR-25 allowlist (no audio, no transcripts, no camera frames).
 */
export function toSyncPayload({ playRewards = [], sessions = [], attempts = [], stressSummaries = [], breakEvents = [] }) {
  const payload = {
    sessions: sessions.map((s) => ({
      clientId: s.clientId,
      childId: s.childId,
      activity: s.activity,
      ...(s.contentBand !== undefined ? { contentBand: s.contentBand } : {}),
      ...(s.level !== undefined ? { level: s.level } : {}),
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      stars: s.stars,
      practiced: s.practiced,
      correct: s.correct,
      partial: Boolean(s.partial),
    })),
    attempts: attempts.map((a) => ({
      sessionClientId: a.sessionClientId,
      promptId: a.promptId,
      status: a.status,
      score: attemptScore(a),
      hintLevel: a.hintLevel ?? 0,
      at: a.at,
    })),
  };

  if (playRewards.length) {
    payload.playRewards = playRewards.map(({ childId, clientId, mode, turns, stars, endedAt }) =>
      ({ childId, clientId, mode, turns, stars, endedAt }));
  }

  if (stressSummaries.length > 0) {
    payload.stressSummaries = stressSummaries.map((item) => ({
      clientId: item.clientId,
      childId: item.childId,
      activity: item.activity ?? null,
      avgStress: item.avgStress,
      peakStress: item.peakStress,
      sampleCount: item.sampleCount,
      at: item.at,
    }));
  }

  if (breakEvents.length > 0) {
    payload.breakEvents = breakEvents.map((item) => ({
      clientId: item.clientId,
      childId: item.childId,
      activity: item.activity ?? null,
      triggerType: item.triggerType || 'sustained_stress',
      ...(item.avgStress !== undefined && item.avgStress !== null ? { avgStress: item.avgStress } : {}),
      ...(item.peakStress !== undefined && item.peakStress !== null ? { peakStress: item.peakStress } : {}),
      startedAt: item.startedAt,
      ...(item.endedAt !== undefined && item.endedAt !== null ? { endedAt: item.endedAt } : {}),
      completed: item.completed !== undefined ? Boolean(item.completed) : true,
    }));
  }

  return payload;
}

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
  isActive,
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
    const response = await postSync(toSyncPayload(batch));
    checkActive(isActive);
    const ack = response?.data;
    assertAcknowledgement(ack, batch);
    if (sessions.length) {
      await sessionStore.markSynced(childId, sessions.map((item) => item.clientId), isActive);
      checkActive(isActive);
    }
    if (stressSummaries.length) {
      await stressStore.markStressSynced(childId, stressSummaries.map((item) => item.clientId));
    }
    if (playRewards.length) {
      await playRewardStore.markPlaySynced(childId, playRewards.map((item) => item.clientId));
      totals.syncedPlayRewards = (totals.syncedPlayRewards || 0) + ack.syncedPlayRewards;
    }
    if (breakEvents.length) {
      await breakStore.markBreaksSynced(childId, breakEvents.map((item) => item.clientId));
      totals.syncedBreakEvents = (totals.syncedBreakEvents || 0) + (ack.syncedBreakEvents ?? 0);
    }
    totals.skipped = false;
    totals.synced += ack.synced;
    totals.syncedAttempts += ack.syncedAttempts ?? 0;
    totals.syncedStressSummaries += ack.syncedStressSummaries ?? 0;
  } while (more);
  return totals.skipped ? { synced: 0, skipped: true } : totals;
}

const confirmsChoices = (record, saved) => saved?.childId === record.childId &&
  saved.version === record.version && saved.audioLocalAllowed === record.audioLocalAllowed &&
  saved.cameraAllowed === record.cameraAllowed && saved.derivedSyncAllowed === record.derivedSyncAllowed;

// Reconcile choices before sending any camera-derived data. A response to a retried
// version can contain an earlier save from a different phone.
async function syncChildConsent(childId, {
  consentStore = defaultConsentStore,
  api: source = { getChildConsent, saveChildConsent },
  isActive,
} = {}) {
  const api = guardedApi(source, isActive);
  const meta = await readSyncMeta(childId);
  const local = await consentStore.loadConsent(childId);
  if (local && meta.consentFingerprint !== keys.consent(local)) {
    let pending = local;
    const result = await api.saveChildConsent(childId, pending);
    if (!confirmsChoices(pending, result?.data?.consent)) {
      const latest = await api.getChildConsent(childId);
      pending = await consentStore.resolveConsentConflict(childId, local, latest?.data?.consent);
      if (!pending) throw new Error('Permissions changed during sync.');
      const retry = await api.saveChildConsent(childId, pending);
      if (!confirmsChoices(pending, retry?.data?.consent)) throw new Error('Permission sync was not confirmed.');
    }
    await writeSyncMeta(childId, { ...meta, consentFingerprint: keys.consent(pending) });
    return true;
  }

  const res = await api.getChildConsent(childId);
  const remote = res?.data?.consent;
  if (remote && await consentStore.restoreConsent(childId, remote, local)) {
    await writeSyncMeta(childId, { ...meta, consentFingerprint: keys.consent(remote) });
  }
  return false;
}

export async function syncChildOnboarding(childId, deps) {
  if (!childId) return { syncedOnboarding: false };
  const changed = await syncChildConsent(childId, deps);
  const details = await syncChildDetails(childId, deps);
  return { syncedOnboarding: changed || details.syncedOnboarding };
}

async function syncBaselines({ childId, baselineStore, api, meta, confirm, isActive }) {
  const history = baselineStore.loadCompletedHistory
    ? await baselineStore.loadCompletedHistory(childId)
    : [await baselineStore.loadLastCompleted(childId)].filter(Boolean);
  const draft = await baselineStore.loadInProgress(childId);
  const pending = pendingCompletions(history, meta);
  if (draft && !history.some((record) => record.baselineId === draft.baselineId) &&
    keys.inProgress(draft) !== meta.inProgressBaselineFingerprint) pending.push(draft);

  for (const record of pending) {
    const saved = (await api.saveChildBaseline(childId, record))?.data?.baseline;
    if (saved?.childId !== childId || saved.baselineId !== record.baselineId) {
      throw new Error('Baseline sync was not confirmed');
    }
    if (record === draft) await confirm('inProgressBaselineFingerprint', keys.inProgress(record));
    else await confirm('completedBaselineFingerprint', keys.completed(record));
  }

  // Backfill phones that used to keep only the latest completion, as well as new installs.
  const refreshHistory = baselineStore.restoreCompletedHistory &&
    (!meta.baselineHistoryRestored || (history.length && canStartNewBaseline(history[0])));
  if (!api.getChildBaselines || (!refreshHistory && (history.length || draft))) return;
  const { data } = await api.getChildBaselines(childId) || {};
  if (!data) return;
  const records = [...(data.baselines || []), data.latestCompleted].filter((item) => item?.status === 'complete');
  const open = data.inProgress;
  if (records.some((item) => item.childId !== childId) || (open && open.childId !== childId)) {
    throw new Error('Baseline child mismatch');
  }

  // Do not mark answers made during the request as uploaded.
  const latest = await baselineStore.loadLastCompleted(childId);
  if (latest?.baselineId !== history[0]?.baselineId) return;
  checkActive(isActive);
  if (records.length && baselineStore.restoreCompletedHistory) {
    const merged = await baselineStore.restoreCompletedHistory(childId, records);
    const newest = merged[0];
    if (records.some((item) => item.baselineId === newest.baselineId)) {
      meta.completedBaselineFingerprint = keys.completed(newest);
    }
  } else if (data.latestCompleted?.status === 'complete' && !latest) {
    await baselineStore.saveBaseline(data.latestCompleted);
    meta.completedBaselineFingerprint = keys.completed(data.latestCompleted);
  }
  if (Array.isArray(data.baselines)) meta.baselineHistoryRestored = true;

  if (draft || open?.status !== 'incomplete') return;
  checkActive(isActive);
  if (baselineStore.restoreDraft) {
    if (!await baselineStore.restoreDraft(childId, open)) return;
  } else {
    if (await baselineStore.loadInProgress(childId)) return;
    await baselineStore.saveBaseline(open);
  }
  meta.inProgressBaselineFingerprint = keys.inProgress(open);
}

// Mastery can predate the active goal. Restore all pages once, compacting
// older scored rounds as they leave the full 200-session cache.
async function restorePractice(childId, api, sessionStore, isActive) {
  const limit = 200;
  let offset = 0;
  const pageEnds = new Set();
  while (true) {
    const { data } = await api.getChildGameSessions(childId, { limit, offset, includeAttempts: true });
    checkActive(isActive);
    const sessions = data?.sessions;
    if (!Array.isArray(sessions) || sessions.some((s) => !s?.clientId || s.childId !== childId)) {
      throw new Error('Invalid session history');
    }
    const hasAttempts = Array.isArray(data.attempts);
    const pageIds = new Set(sessions.map((s) => s.clientId));
    if (hasAttempts && data.attempts.some((a) => !pageIds.has(a?.sessionClientId) ||
        !a.promptId || !Number.isFinite(a.at))) throw new Error('Invalid session attempts');
    await sessionStore.mergeSyncedSessions(childId, sessions, hasAttempts ? data.attempts : [], isActive);
    checkActive(isActive);
    const last = sessions[sessions.length - 1];
    if (!hasAttempts || !data.pagination?.hasMore) return hasAttempts;
    if (!last || pageEnds.has(last.clientId) || !Number.isFinite(last.endedAt)) throw new Error('Invalid history page');
    pageEnds.add(last.clientId);
    offset += sessions.length;
  }
}

async function syncAvatar({ childId, avatarStore, api, meta, confirm, isActive }) {
  if (!avatarStore?.loadSavedAvatar || !api.getChildAvatar || !api.saveChildAvatar) return;
  const localAvatar = await avatarStore.loadSavedAvatar(childId);
  if (localAvatar) {
    const fingerprint = keys.avatar(localAvatar);
    if (meta.avatarFingerprint !== fingerprint) {
      const saved = (await api.saveChildAvatar(childId, localAvatar))?.data;
      // A name-only edit from a legacy record can return an outfit already
      // saved on another phone. Confirm the fields sent before adopting it.
      const preservedLook = localAvatar.appearance === undefined && saved?.avatar?.appearance !== undefined;
      const echoed = preservedLook ? { ...saved.avatar, appearance: undefined } : saved?.avatar;
      if (!echoed || saved.childId !== childId || keys.avatar(echoed) !== fingerprint) {
        throw new Error('Avatar sync was not confirmed');
      }
      if (preservedLook) {
        await avatarStore.saveAvatar(childId, saved.avatar, { expected: localAvatar, isActive });
      }
      await confirm('avatarFingerprint', keys.avatar(saved.avatar));
    }
  } else if (!meta.avatarFingerprint) {
    const avatarRes = await api.getChildAvatar(childId);
    if (avatarRes?.data?.childId && avatarRes.data.childId !== childId) throw new Error('Avatar child mismatch');
    const remoteAvatar = avatarRes?.data?.avatar;
    if (remoteAvatar) {
      if (keys.avatar(remoteAvatar) !== keys.avatar(defaultAvatarStore.DEFAULT_AVATAR)) {
        checkActive(isActive);
        await avatarStore.saveAvatar(childId, remoteAvatar, { expected: null, isActive });
      }
      meta.avatarFingerprint = keys.avatar(remoteAvatar);
    }
  }
}

async function syncChildDetails(
  childId,
  {
    goalsStore = defaultGoalsStore,
    baselineStore = defaultBaselineStore,
    avatarStore = defaultAvatarStore,
    rewardStore = defaultRewardStore,
    playRewardStore = defaultPlayRewards,
    sessionStore = defaultSessionStore,
    isActive,
    api: source = {
      getChildAvatar,
      saveChildAvatar,
      getChildGoals,
      saveChildGoals,
      getChildBaselines,
      saveChildBaseline,
      getChildGameProgress,
      getChildGameSessions,
    },
  } = {},
) {
  if (!childId) return { syncedOnboarding: false };

  const meta = await readSyncMeta(childId);
  const api = guardedApi(source, isActive);
  const nextMeta = { ...meta };
  let updated = false;
  // Persist each successful upload even if the next endpoint is unavailable.
  const confirm = async (field, value) => {
    checkActive(isActive);
    nextMeta[field] = value;
    await writeSyncMeta(childId, nextMeta);
    updated = true;
  };

  const localGoals = await goalsStore.getGoals(childId, { strict: true });
  if (Array.isArray(localGoals)) {
    const fingerprint = keys.goals(localGoals);
    if (meta.goalsFingerprint !== fingerprint) {
      const saved = (await api.saveChildGoals(childId, localGoals))?.data?.goals;
      if (!sameGoals(localGoals, saved)) {
        throw new Error('Goal sync was not confirmed');
      }
      await confirm('goalsFingerprint', fingerprint);
    }
  } else {
    const res = await api.getChildGoals(childId);
    const remoteGoals = res?.data?.goals;
    if (Array.isArray(remoteGoals) && remoteGoals.length > 0 && !(await goalsStore.getGoals(childId, { strict: true }))) {
      checkActive(isActive);
      await goalsStore.saveGoals(childId, remoteGoals, { expected: null });
      nextMeta.goalsFingerprint = keys.goals(remoteGoals);
    }
  }

  await syncBaselines({ childId, baselineStore, api, meta: nextMeta, confirm, isActive });

  await syncAvatar({ childId, avatarStore, api, meta: nextMeta, confirm, isActive });

  if ((!meta.rewardsRestored || !meta.playRewardsRestored) && api.getChildGameProgress) {
    const { data } = await api.getChildGameProgress(childId, { tzOffsetMinutes: -new Date().getTimezoneOffset() });
    if (data?.childId && data.childId !== childId) throw new Error('Reward profile mismatch');
    if (!meta.playRewardsRestored && Array.isArray(data?.playRewards)) {
      checkActive(isActive);
      await playRewardStore.restorePlayRewards(childId, data.playRewards, isActive);
      nextMeta.playRewardsRestored = true;
    }
    if (!meta.rewardsRestored && rewardStore?.getRewards && Number.isInteger(data?.totalStars)) {
      const localRewards = await rewardStore.getRewards(childId);
      if (data.totalStars > 0 && !localRewards?.totalStars) {
        checkActive(isActive);
        await rewardStore.restoreRewards(childId, data, Date.now(), isActive);
      }
      nextMeta.rewardsRestored = true;
    }
  }

  // Rebuild older compact goal records once from the original attempts.
  // Only a complete restore earns the checkpoint. A retry merges by record ID.
  if (meta.progressHistoryVersion !== PROGRESS_HISTORY_VERSION && sessionStore?.mergeSyncedSessions && api.getChildGameSessions) {
    if (await restorePractice(childId, api, sessionStore, isActive)) {
      nextMeta.progressHistoryVersion = PROGRESS_HISTORY_VERSION;
    }
  }

  checkActive(isActive);
  await writeSyncMeta(childId, nextMeta);
  return { syncedOnboarding: updated };
}

/**
 * Syncs unsynced sessions and onboarding records for all provided child ids.
 */
export async function syncAllChildren(childIds, deps = {}) {
  const ids = Array.from(new Set((childIds || []).filter(Boolean)));
  let totalSynced = 0;
  const onboarding = { ...deps.onboardingDeps, isActive: deps.isActive };
  for (const childId of ids) {
    checkActive(deps.isActive);
    if (!deps.sessionsOnly) await syncChildConsent(childId, onboarding);
    const result = await syncChildSessions(childId, deps);
    totalSynced += result.synced || 0;
    if (!deps.sessionsOnly) await syncChildDetails(childId, onboarding);
  }
  return { synced: totalSynced };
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
      if (attempt >= maxRetries || !transient(error)) return { synced: 0, failed: true, error };
      await sleep(baseDelayMs * (2 ** attempt));
    }
  }
}
