import AsyncStorage from '../../storage/protectedStorage';
import { canUseMood } from '../../../../backend/src/shared/moodPolicy';
import { AVATAR, isDefaultAppearance } from '../../../../backend/src/shared/avatarPolicy';
import { loadCompletedHistory, loadInProgress } from '../m01_onboarding/baselineStore';
import { loadConsent } from '../m01_onboarding/consentStore';
import { getGoals } from '../m01_onboarding/goalsStore';
import { loadSavedAvatar } from '../m02_avatar/avatarStore';
import * as playRewards from '../m03_games/playRewardStore';
import * as sessions from '../m03_games/sessionStore';
import * as stress from '../m05_vision_ai/stressStore';
import { pendingAttention } from '../m05_vision_ai/attentionStore';
import * as breaks from '../m07_intervention/breakStore';

const metaKey = (childId) => `@silent_screen/onboarding_sync_meta/${childId}`;

export async function readSyncMeta(childId) {
  const raw = await AsyncStorage.getItem(metaKey(childId));
  if (!raw) return {};
  const meta = JSON.parse(raw);
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error('Invalid sync metadata');
  return meta;
}

export const writeSyncMeta = (childId, meta) => AsyncStorage.setItem(metaKey(childId), JSON.stringify(meta));

// Use exactly the same comparison for the portal count and the uploader.
export const fingerprint = {
  consent: (c) => `${c.version}:${c.updatedAt}`,
  goals: (goals) => JSON.stringify(goals),
  completed: (b) => `${b.baselineId}:${b.completedAt}`,
  inProgress: (b) => `${b.baselineId}:${b.responses?.length || 0}:${b.attempts}`,
  avatar: ({ name, background, appearance }) => {
    // Preserve the stored fingerprint of legacy records and explicit resets.
    const base = `${name || ''}:${background || 'none'}`;
    if (isDefaultAppearance(appearance)) return base;
    return JSON.stringify([base, appearance.outfit, ...AVATAR.ACCESSORIES.map((key) => appearance[key])]);
  },
};

// Upload oldest first. The last confirmed record is also the boundary for restored history.
export function pendingCompletions(history, meta) {
  const index = history.findIndex((item) => fingerprint.completed(item) === meta.completedBaselineFingerprint);
  return history.slice(0, index < 0 ? history.length : index).reverse();
}

export async function readPendingProgress(childId, {
  sessionStore = sessions,
  playRewardStore = playRewards,
  stressStore = stress,
  breakStore = breaks,
} = {}) {
  const [pending, summaries, events, receipts] = await Promise.all([
    sessionStore.getUnsynced(childId),
    stressStore?.getUnsyncedStressSummaries?.(childId) ?? [],
    breakStore?.getUnsyncedBreakEvents?.(childId) ?? [],
    playRewardStore?.pendingPlayRewards?.(childId) ?? [],
  ]);
  if (pending.sessions.some((record) => record.childId !== childId)) throw new Error('Session child mismatch');
  const consent = summaries.length || events.length ? await loadConsent(childId) : null;
  const share = consent?.cameraAllowed === true && consent?.derivedSyncAllowed === true;
  return {
    ...pending,
    playRewards: receipts.filter((item) => item.childId === childId),
    stressSummaries: share ? summaries.filter((item) => item.childId === childId &&
      (!item.mood || (canUseMood(consent) && item.consentVersion === consent.version))) : [],
    breakEvents: events.filter((item) => {
      const derived = (item.triggerType || 'sustained_stress') === 'sustained_stress' ||
        item.avgStress != null || item.peakStress != null;
      return item.childId === childId && (share || !derived || item.dismissalOnly === true);
    }),
  };
}

export async function getPendingCount(childId) {
  if (!childId) return 0;
  const [progress, meta, consent, goals, completed, inProgress, avatar, attention] = await Promise.all([
    readPendingProgress(childId), readSyncMeta(childId), loadConsent(childId), getGoals(childId, { strict: true }),
    loadCompletedHistory(childId), loadInProgress(childId), loadSavedAvatar(childId), pendingAttention(childId),
  ]);
  const changes = [
    consent && fingerprint.consent(consent) !== meta.consentFingerprint,
    goals && fingerprint.goals(goals) !== meta.goalsFingerprint,
    inProgress && !completed.some((b) => b.baselineId === inProgress.baselineId) && fingerprint.inProgress(inProgress) !== meta.inProgressBaselineFingerprint,
    avatar && fingerprint.avatar(avatar) !== meta.avatarFingerprint,
  ];
  return attention.length + progress.sessions.length + progress.attempts.length + progress.stressSummaries.length +
    progress.breakEvents.length + progress.playRewards.length + changes.filter(Boolean).length + pendingCompletions(completed, meta).length;
}
