import { trophySummary } from '../../../../backend/src/shared/trophyPolicy';
import { childRounds } from '../../../../backend/src/shared/practiceHistory';
import { firstLevels, learningHistory, vocabularyEvents } from '../../../../backend/src/shared/learningHistory';
import { ACTIVITIES } from '../../utils/constants';
import { colourIds } from '../../../../backend/src/shared/colourCatalog';
import { soundPractice } from './soundPractice';
import { practicePeriod } from './practiceStats';
import { evaluateGoalsProgress, goalBadges } from '../m01_onboarding/goalRules';
import { summarizeActivityLevels } from '../m06_difficulty/nextDifficulty';

export { summarizeActivityLevels, evaluateGoalsProgress };

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export function summarizeHintHotspots(attempts = [], limit = 4) {
  const counts = new Map();
  for (const a of attempts) {
    if (!a?.promptId) continue;
    const prev = counts.get(a.promptId) || { promptId: a.promptId, hints: 0, attempts: 0 };
    prev.attempts += 1;
    if ((a.hintLevel || 0) > 0) prev.hints += 1;
    counts.set(a.promptId, prev);
  }

  return Array.from(counts.values())
    .filter((item) => item.hints > 0)
    .sort((a, b) => b.hints - a.hints || b.attempts - a.attempts)
    .slice(0, limit);
}

/**
 * Summarizes recent derived stress checks without making clinical/medical claims (CON-6).
 */
export function summarizeStressEvents(stressSummaries = [], now = Date.now()) {
  const weekCutoff = now - WEEK_MS;
  const sorted = [...stressSummaries]
    .filter((s) => s && typeof s === 'object')
    .sort((a, b) => (b.at || 0) - (a.at || 0));
  const weekly = sorted.filter((s) => (s.at || 0) >= weekCutoff);
  const latest = sorted[0] || null;

  return {
    weeklyCount: weekly.length,
    latestAvgStress: latest ? Math.round((latest.avgStress || 0) * 100) : null,
    latestPeakStress: latest ? Math.round((latest.peakStress || 0) * 100) : null,
  };
}

// Count completed speech rounds with an incorrect answer once per target.
// Silence, unclear recordings and repeated retries don't inflate the count.
export function colourPractice(sessions, attempts, since, matches) {
  const rounds = new Set(sessions.filter((s) => s.clientId && !s.partial &&
    s.activity === ACTIVITIES.COLOUR_MATCHING && s.endedAt >= since).map((s) => s.clientId));
  const misses = new Map();
  for (const attempt of attempts) {
    if (attempt?.status !== 'incorrect') continue;
    const { sessionClientId, promptId } = attempt;
    if (!rounds.has(sessionClientId) || !colourIds.includes(promptId)) continue;
    if (!misses.has(promptId)) misses.set(promptId, new Set());
    misses.get(promptId).add(sessionClientId);
  }
  const review = Array.from(misses, ([id, ids]) => ({ id, count: ids.size }))
    .sort((a, b) => b.count - a.count).slice(0, 3);
  return matches || review.length ? { matches, review } : null;
}

/**
 * Computes single-child dashboard analytics (BR-19: never compares two children).
 */
export function computeDashboardStats({
  childId = null,
  age,
  levelArchive = [],
  trophyArchive = [],
  playRewards = [],
  playHistoryUnavailable = false,
  sessions = [],
  attempts = [],
  colourMatches = null,
  earlier = [],
  reportArchive = [],
  goals = [],
  previousGoals = [],
  goalHistoryUnavailable = false,
  stressSummaries = [],
  breakEvents = [],
  rewards = { totalStars: 0, todayStars: 0 },
  now = Date.now(),
}) {
  const weekCutoff = now - WEEK_MS;
  const sorted = childRounds(sessions, childId).filter((s) => (s.endedAt || s.startedAt) <= now)
    .sort((a, b) => (b.endedAt || b.startedAt) - (a.endedAt || a.startedAt));
  const { practice, clarity } = practicePeriod(sorted, 7, now, playRewards, { attempts, reportArchive, childId });
  const history = learningHistory({ childId, sessions: sorted, attempts, reportArchive, now });
  const receipts = childRounds(playRewards || [], childId).filter((row) => row.endedAt <= now);
  const lastActivity = receipts.reduce((at, row) => Math.max(at, row.endedAt),
    history[history.length - 1]?.endedAt || 0);
  const summaries = childRounds(stressSummaries, childId).filter((row) => row.at <= now);
  // Only completed minutes count. A 9m 45s session must not complete a 10-minute goal.
  const todayMinutes = Math.floor(practice.daily[practice.daily.length - 1].minutes);
  const rounds = new Map([...history, ...receipts]
    .filter((row) => row?.clientId && (!row.childId || row.childId === childId))
    .map((row) => [row.clientId, row]));
  const breakHistory = breakEvents.filter((row) => Number.isFinite(row?.startedAt) &&
    (!row.childId || row.childId === childId)).sort((a, b) => b.startedAt - a.startedAt)
    .map((row) => {
      const played = rounds.get(row.sessionClientId);
      return played ? { ...row, turns: played.practiced ?? played.turns, stars: played.stars } : row;
    });
  const weeklyBreaksCount = breakHistory.filter((row) => row.startedAt >= weekCutoff && row.startedAt <= now).length;

  return {
    totalStars: rewards?.totalStars ?? 0,
    childId, now, history, receipts, summaries, lastActivity,
    historyUnavailable: goalHistoryUnavailable || playHistoryUnavailable || playRewards === null,
    events: vocabularyEvents(history),
    firstLevels: firstLevels(history),
    goalBadges: goalBadges([...previousGoals, ...goals], history, now),
    todayStars: rewards?.todayStars ?? 0,
    practice,
    clarity,
    weeklySessionsCount: practice.sessions,
    weeklyMinutes: practice.minutes,
    todayMinutes,
    weeklyPracticed: practice.practiced,
    weeklyCorrect: practice.correct,
    weeklyStars: practice.stars,
    goalProgress: evaluateGoalsProgress({ childId, goals, sessions: sorted, attempts, earlier, now }),
    recentSessions: sorted.slice(0, 5),
    topHintedPrompts: summarizeHintHotspots(attempts),
    sounds: soundPractice(sorted, attempts, weekCutoff),
    colours: colourPractice(sorted, attempts, weekCutoff, colourMatches),
    trophies: playRewards && trophySummary({ childId, sessions: sorted, trophyArchive, playRewards,
      tzOffsetMinutes: -new Date(now).getTimezoneOffset(), now }),
    activityLevels: summarizeActivityLevels({ childId, age, sessions: sorted, attempts, levelArchive }),
    stressOverview: summarizeStressEvents(summaries, now),
    weeklyBreaksCount,
    breakHistory,
  };
}
