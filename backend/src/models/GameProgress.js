const Session = require('./Session');
const Attempt = require('./Attempt');
const { ACTIVITIES, LEVELS } = require('../shared/practiceCatalog');
const { summarizeActivityLevels } = require('../shared/levelProgress');

const DAILY_MILESTONE_STARS = 10;
const ACTIVITY_IDS = Object.values(ACTIVITIES);

/**
 * Returns the UTC timestamp (ms) of local day start given optional timezone offset east of UTC in minutes.
 */
function startOfDayWithOffset(now, tzOffsetMinutes = 0) {
  const offsetMs = Number.isInteger(tzOffsetMinutes) ? tzOffsetMinutes * 60 * 1000 : 0;
  const shifted = new Date(now + offsetMs);
  const shiftedMidnight = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  return shiftedMidnight - offsetMs;
}

function levelMap(sessions, { age, childId, attempts = [] }) {
  const levels = {};
  for (const entry of summarizeActivityLevels({ sessions, age, childId, attempts })) {
    const { level, unlocked, mastered, total, pending, streak, lastEvaluation, changes } = entry;
    levels[entry.activity] = { level, unlocked, mastered, total, pending, streak, lastEvaluation, changes };
  }
  return levels;
}

/**
 * Computes single-child rewards, unlocked levels, and per-activity game progress (FR-6, FR-8, BR-14, BR-19, BR-28).
 */
function computeChildProgress(sessions = [], now = Date.now(), options = {}) {
  const { tzOffsetMinutes = 0 } = options;
  const dayStart = startOfDayWithOffset(now, tzOffsetMinutes);
  let totalStars = 0;
  let todayStars = 0;

  const levels = options.levels ?? levelMap(sessions, options);
  const byActivity = {};
  for (const id of ACTIVITY_IDS) {
    const diff = levels[id];
    byActivity[id] = {
      activity: id,
      currentLevel: diff.level,
      unlockedLevels: diff.unlocked,
      sessionsCount: 0,
      completedCount: 0,
      totalPracticed: 0,
      totalCorrect: 0,
      accuracyPercent: 0,
      starsEarned: 0,
      lastPlayedAt: null
    };
  }

  for (const s of sessions) {
    const earned = !s.partial ? (s.stars || 0) : 0;
    totalStars += earned;
    if ((s.endedAt || 0) >= dayStart) {
      todayStars += earned;
    }

    const bucket = byActivity[s.activity];
    if (!bucket) continue;

    bucket.sessionsCount += 1;
    if (!s.partial) bucket.completedCount += 1;
    bucket.totalPracticed += s.practiced || 0;
    bucket.totalCorrect += s.correct || 0;
    bucket.starsEarned += earned;
    if (s.endedAt && (!bucket.lastPlayedAt || s.endedAt > bucket.lastPlayedAt)) {
      bucket.lastPlayedAt = s.endedAt;
    }
  }

  for (const bucket of Object.values(byActivity)) {
    bucket.accuracyPercent = bucket.totalPracticed > 0
      ? Math.round((bucket.totalCorrect / bucket.totalPracticed) * 100)
      : 0;
  }

  return {
    totalStars,
    todayStars,
    dailyMilestoneStars: DAILY_MILESTONE_STARS,
    milestoneReachedToday: todayStars >= DAILY_MILESTONE_STARS,
    totalSessions: sessions.length,
    levels,
    activities: Object.values(byActivity),
    recentSessions: sessions.slice(0, 10)
  };
}

async function loadProgress(guardianId, childId) {
  const sessions = await Session.findAllByGuardian(guardianId, { childId });
  const ids = sessions.filter((s) => !s.partial).map((s) => s.clientId);
  const attempts = await Attempt.findByGuardianSessions(guardianId, ids);
  return { sessions, attempts };
}

async function getLevelsForChild(guardianId, childId, age) {
  const { sessions, attempts } = await loadProgress(guardianId, childId);
  return { childId, levels: levelMap(sessions, { childId, age, attempts }) };
}

async function getProgressForChild(guardianId, childId, now = Date.now(), options = {}) {
  const { sessions, attempts } = await loadProgress(guardianId, childId);
  return { childId, ...computeChildProgress(sessions, now, { ...options, childId, attempts }) };
}

module.exports = {
  ACTIVITY_IDS,
  DAILY_MILESTONE_STARS,
  LEVELS,
  startOfDayWithOffset,
  computeChildProgress,
  getLevelsForChild,
  getProgressForChild
};
