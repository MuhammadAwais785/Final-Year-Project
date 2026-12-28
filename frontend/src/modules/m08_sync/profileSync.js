import { getChildGameProgress, getChildGameSessions } from '../../api/games';
import {
  getChildAvatar, getChildBaselines, getChildGoals, saveChildAvatar, saveChildBaseline, saveChildGoals,
} from '../../api/profiles';
import * as defaultBaselineStore from '../m01_onboarding/baselineStore';
import * as defaultGoalsStore from '../m01_onboarding/goalsStore';
import * as defaultAvatarStore from '../m02_avatar/avatarStore';
import * as defaultPlayRewards from '../m03_games/playRewardStore';
import * as defaultRewardStore from '../m03_games/rewardStore';
import * as defaultSessionStore from '../m03_games/sessionStore';
import { checkActive, guardedApi } from './syncGuard';
import { readSyncMeta, writeSyncMeta } from './pendingSync';
import { syncGoals, syncAvatar } from './preferenceSync';
import { restoreProgress } from './restoreProgress';
import { syncBaselines } from './baselineSync';

export async function syncChildDetails(
  childId,
  {
    goalsStore = defaultGoalsStore,
    baselineStore = defaultBaselineStore,
    avatarStore = defaultAvatarStore,
    rewardStore = defaultRewardStore,
    playRewardStore = defaultPlayRewards,
    sessionStore = defaultSessionStore,
    isActive, revisions, onConfirmed, onConflict, checkPower,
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
  const api = guardedApi(source, isActive, checkPower);
  const nextMeta = { ...meta };
  let updated = false;
  // Persist each successful upload even if the next endpoint is unavailable.
  const confirm = async (field, value) => {
    checkActive(isActive);
    nextMeta[field] = value;
    await writeSyncMeta(childId, nextMeta);
    onConfirmed?.(1);
    updated = true;
  };

  const context = { childId, api, meta: nextMeta, confirm, isActive, revisions, onConflict };
  await syncGoals({ ...context, goalsStore });
  await syncBaselines({ ...context, baselineStore });
  await syncAvatar({ ...context, avatarStore });
  await restoreProgress({ ...context, sessionStore, rewardStore, playRewardStore });
  checkActive(isActive);
  if (revisions) nextMeta.cloud = revisions;
  if (JSON.stringify(meta) !== JSON.stringify(nextMeta)) await writeSyncMeta(childId, nextMeta);
  return { syncedOnboarding: updated };
}
