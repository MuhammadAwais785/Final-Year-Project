import AsyncStorage from '@react-native-async-storage/async-storage';
import { getChildGameProgress, getChildGameSessions } from '../../api/games';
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
import * as defaultBaselineStore from '../m01_onboarding/baselineStore';
import * as defaultConsentStore from '../m01_onboarding/consentStore';
import * as defaultGoalsStore from '../m01_onboarding/goalsStore';
import * as defaultAvatarStore from '../m02_avatar/avatarStore';
import * as defaultRewardStore from '../m03_games/rewardStore';
import * as defaultSessionStore from '../m03_games/sessionStore';
import * as defaultStressStore from '../m05_vision_ai/stressStore';
import * as defaultBreakStore from '../m07_intervention/breakStore';

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const onboardingMetaKey = (childId) => `@silent_screen/onboarding_sync_meta/${childId}`;

async function readSyncMeta(childId) {
  try {
    const raw = await AsyncStorage.getItem(onboardingMetaKey(childId));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function writeSyncMeta(childId, meta) {
  try {
    await AsyncStorage.setItem(onboardingMetaKey(childId), JSON.stringify(meta));
  } catch {
    // Non-fatal metadata cache failure
  }
}

/**
 * Strips local-only fields (such as `synced`) so the payload strictly matches
 * the backend BR-20 / BR-25 allowlist (no audio, no transcripts, no camera frames).
 */
export function toSyncPayload({ sessions = [], attempts = [], stressSummaries = [], breakEvents = [] }) {
  const payload = {
    sessions: sessions.map((s) => ({
      clientId: s.clientId,
      childId: s.childId,
      activity: s.activity,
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
      score: a.score ?? null,
      hintLevel: a.hintLevel ?? 0,
      at: a.at,
    })),
  };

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

/**
 * Syncs unsynced sessions, attempts, derived stress summaries, and calming break events.
 * Local records are never deleted if the network request fails.
 */
export async function syncChildSessions(
  childId,
  {
    sessionStore = defaultSessionStore,
    stressStore = defaultStressStore,
    breakStore = defaultBreakStore,
    postSync = syncData,
  } = {},
) {
  if (!childId) return { synced: 0, skipped: true };

  const [unsynced, unsyncedStress, unsyncedBreaks] = await Promise.all([
    sessionStore.getUnsynced(childId),
    stressStore?.getUnsyncedStressSummaries
      ? stressStore.getUnsyncedStressSummaries(childId)
      : Promise.resolve([]),
    breakStore?.getUnsyncedBreakEvents
      ? breakStore.getUnsyncedBreakEvents(childId)
      : Promise.resolve([]),
  ]);

  if (
    !unsynced.sessions.length &&
    !unsynced.attempts.length &&
    !unsyncedStress.length &&
    !unsyncedBreaks.length
  ) {
    return { synced: 0, skipped: true };
  }

  const payload = toSyncPayload({
    ...unsynced,
    stressSummaries: unsyncedStress,
    breakEvents: unsyncedBreaks,
  });
  const response = await postSync(payload);
  const clientIds = unsynced.sessions.map((s) => s.clientId);
  await sessionStore.markSynced(childId, clientIds);

  if (unsyncedStress.length > 0 && stressStore?.markStressSynced) {
    await stressStore.markStressSynced(childId, unsyncedStress.map((s) => s.clientId));
  }

  if (unsyncedBreaks.length > 0 && breakStore?.markBreaksSynced) {
    await breakStore.markBreaksSynced(childId, unsyncedBreaks.map((b) => b.clientId));
  }

  const result = {
    synced: response?.data?.synced ?? clientIds.length,
    syncedAttempts: response?.data?.syncedAttempts ?? payload.attempts.length,
    syncedStressSummaries: response?.data?.syncedStressSummaries ?? unsyncedStress.length,
    skipped: false,
  };

  if (unsyncedBreaks.length > 0) {
    result.syncedBreakEvents = response?.data?.syncedBreakEvents ?? unsyncedBreaks.length;
  }

  return result;
}

/**
 * Bidirectional sync for child consent, goals, baseline records, Doctor avatar, and earned stars (M-08).
 */
export async function syncChildOnboarding(
  childId,
  {
    consentStore = defaultConsentStore,
    goalsStore = defaultGoalsStore,
    baselineStore = defaultBaselineStore,
    avatarStore = defaultAvatarStore,
    rewardStore = defaultRewardStore,
    sessionStore = defaultSessionStore,
    api = {
      getChildAvatar,
      saveChildAvatar,
      getChildConsent,
      saveChildConsent,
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
  const nextMeta = { ...meta };
  let updated = false;

  const localConsent = await consentStore.loadConsent(childId);
  if (localConsent) {
    const fingerprint = `${localConsent.version}:${localConsent.updatedAt}`;
    if (meta.consentFingerprint !== fingerprint) {
      await api.saveChildConsent(childId, localConsent);
      nextMeta.consentFingerprint = fingerprint;
      updated = true;
    }
  } else {
    const res = await api.getChildConsent(childId);
    const remote = res?.data?.consent;
    if (remote && typeof remote.audioLocalAllowed === 'boolean') {
      await AsyncStorage.setItem(`@silent_screen/consent/${childId}`, JSON.stringify(remote));
      nextMeta.consentFingerprint = `${remote.version}:${remote.updatedAt}`;
    }
  }

  const localGoals = await goalsStore.getGoals(childId);
  if (localGoals && localGoals.length > 0) {
    const fingerprint = JSON.stringify(localGoals);
    if (meta.goalsFingerprint !== fingerprint) {
      await api.saveChildGoals(childId, localGoals);
      nextMeta.goalsFingerprint = fingerprint;
      updated = true;
    }
  } else {
    const res = await api.getChildGoals(childId);
    const remoteGoals = res?.data?.goals;
    if (Array.isArray(remoteGoals) && remoteGoals.length > 0) {
      await goalsStore.saveGoals(childId, remoteGoals);
      nextMeta.goalsFingerprint = JSON.stringify(remoteGoals);
    }
  }

  const [localCompleted, localInProgress] = await Promise.all([
    baselineStore.loadLastCompleted(childId),
    baselineStore.loadInProgress(childId),
  ]);

  if (localCompleted) {
    const fingerprint = `${localCompleted.baselineId}:${localCompleted.completedAt}`;
    if (meta.completedBaselineFingerprint !== fingerprint) {
      await api.saveChildBaseline(childId, localCompleted);
      nextMeta.completedBaselineFingerprint = fingerprint;
      updated = true;
    }
  }

  if (localInProgress) {
    const fingerprint = `${localInProgress.baselineId}:${localInProgress.responses?.length || 0}:${localInProgress.attempts}`;
    if (meta.inProgressBaselineFingerprint !== fingerprint) {
      await api.saveChildBaseline(childId, localInProgress);
      nextMeta.inProgressBaselineFingerprint = fingerprint;
      updated = true;
    }
  }

  if (!localCompleted && !localInProgress) {
    const res = await api.getChildBaselines(childId);
    const remoteCompleted = res?.data?.latestCompleted;
    const remoteInProgress = res?.data?.inProgress;
    if (remoteCompleted?.status === 'complete') {
      await baselineStore.saveBaseline(remoteCompleted);
      nextMeta.completedBaselineFingerprint = `${remoteCompleted.baselineId}:${remoteCompleted.completedAt}`;
    }
    if (remoteInProgress?.status === 'incomplete') {
      await baselineStore.saveBaseline(remoteInProgress);
      nextMeta.inProgressBaselineFingerprint = `${remoteInProgress.baselineId}:${remoteInProgress.responses?.length || 0}:${remoteInProgress.attempts}`;
    }
  }

  if (avatarStore?.loadSavedAvatar && api.getChildAvatar && api.saveChildAvatar) {
    const localAvatar = await avatarStore.loadSavedAvatar(childId);
    if (localAvatar) {
      const fingerprint = `${localAvatar.name || ''}:${localAvatar.background}`;
      if (meta.avatarFingerprint !== fingerprint) {
        await api.saveChildAvatar(childId, localAvatar);
        nextMeta.avatarFingerprint = fingerprint;
        updated = true;
      }
    } else if (!meta.avatarFingerprint) {
      const avatarRes = await api.getChildAvatar(childId);
      const remoteAvatar = avatarRes?.data?.avatar;
      if (remoteAvatar) {
        if (remoteAvatar.name || (remoteAvatar.background && remoteAvatar.background !== 'none')) {
          await avatarStore.saveAvatar(childId, remoteAvatar).catch(() => {});
        }
        nextMeta.avatarFingerprint = `${remoteAvatar.name || ''}:${remoteAvatar.background || 'none'}`;
      }
    }
  }

  if (!meta.rewardsRestored && rewardStore?.getRewards && api.getChildGameProgress) {
    const localRewards = await rewardStore.getRewards(childId);
    if ((localRewards?.totalStars || 0) === 0) {
      const progressRes = await api.getChildGameProgress(childId);
      const serverStars = progressRes?.data?.totalStars || 0;
      if (serverStars > 0) {
        await rewardStore.addStars(childId, serverStars);
      }
      if (progressRes?.data && typeof progressRes.data.totalStars === 'number') {
        nextMeta.rewardsRestored = true;
      }
    } else {
      nextMeta.rewardsRestored = true;
    }
  }

  if (!meta.sessionsRestored && sessionStore?.getSessions && sessionStore?.mergeSyncedSessions && api.getChildGameSessions) {
    const localSessions = await sessionStore.getSessions(childId);
    if (!localSessions || localSessions.length === 0) {
      const sessionsRes = await api.getChildGameSessions(childId, { limit: 200 });
      const remoteSessions = sessionsRes?.data?.sessions;
      if (Array.isArray(remoteSessions)) {
        if (remoteSessions.length > 0) {
          await sessionStore.mergeSyncedSessions(childId, remoteSessions);
        }
        nextMeta.sessionsRestored = true;
      }
    } else {
      nextMeta.sessionsRestored = true;
    }
  }

  await writeSyncMeta(childId, nextMeta);
  return { syncedOnboarding: updated };
}

/**
 * Syncs unsynced sessions and onboarding records for all provided child ids.
 */
export async function syncAllChildren(childIds, deps = {}) {
  const ids = Array.from(new Set((childIds || []).filter(Boolean)));
  let totalSynced = 0;
  for (const childId of ids) {
    const result = await syncChildSessions(childId, deps);
    totalSynced += result.synced || 0;
    if (!deps.sessionsOnly) {
      await syncChildOnboarding(childId, deps.onboardingDeps);
    }
  }
  return { synced: totalSynced };
}

let activeSync = null;

/**
 * Runs sync with exponential backoff on transient failures.
 * Stops immediately on 401 (invoking `onUnauthorized`) or 400 validation errors.
 */
export async function syncWithRetry(
  childIds,
  {
    maxRetries = 3,
    baseDelayMs = 1000,
    sleep = defaultSleep,
    onUnauthorized,
    ...deps
  } = {},
) {
  if (activeSync) return activeSync;

  const task = (async () => {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await syncAllChildren(childIds, deps);
      } catch (error) {
        const status = error?.response?.status;
        if (status === 401) {
          onUnauthorized?.();
          return { synced: 0, unauthorized: true };
        }
        if (status === 400 || attempt === maxRetries) {
          return { synced: 0, failed: true, error };
        }
        await sleep(baseDelayMs * (2 ** attempt));
      }
    }
    return { synced: 0, failed: true };
  })();

  activeSync = task;
  try {
    return await task;
  } finally {
    if (activeSync === task) activeSync = null;
  }
}
