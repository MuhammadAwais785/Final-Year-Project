import { PROGRESS_HISTORY_VERSION } from '../../../../backend/src/shared/speechScoring';
import { checkActive } from './syncGuard';
import { hasReportHistory, REPORT_ARCHIVE_VERSION } from '../m03_games/reportArchive';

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

export async function restoreProgress({ childId, api, sessionStore, rewardStore, playRewardStore, isActive, meta, revisions }) {
  const changed = !!revisions && revisions.progress !== meta.cloud?.progress;
  if ((changed || !meta.rewardsRestored || !meta.playRewardsRestored) && api.getChildGameProgress) {
    const { data } = await api.getChildGameProgress(childId, { tzOffsetMinutes: -new Date().getTimezoneOffset() });
    if (revisions && (data?.childId !== childId || !Array.isArray(data.playRewards) ||
        !Number.isInteger(data.totalStars) || data.totalStars < 0)) throw new Error('Invalid cloud progress');
    if (data?.childId && data.childId !== childId) throw new Error('Reward profile mismatch');
    if ((changed || !meta.playRewardsRestored) && Array.isArray(data?.playRewards)) {
      checkActive(isActive);
      await playRewardStore.restorePlayRewards(childId, data.playRewards, isActive);
      meta.playRewardsRestored = true;
    }
    if ((changed || !meta.rewardsRestored) && rewardStore?.getRewards && Number.isInteger(data?.totalStars)) {
      checkActive(isActive);
      if (data.totalStars > 0) await rewardStore.restoreRewards(childId, data, Date.now(), isActive);
      meta.rewardsRestored = true;
    }
  }
  if ((changed || !hasReportHistory(meta)) &&
      sessionStore?.mergeSyncedSessions && api.getChildGameSessions) {
    if (await restorePractice(childId, api, sessionStore, isActive)) {
      meta.progressHistoryVersion = PROGRESS_HISTORY_VERSION;
      meta.reportArchiveVersion = REPORT_ARCHIVE_VERSION;
      meta.hasLessonArchive = true;
    }
  }
}
