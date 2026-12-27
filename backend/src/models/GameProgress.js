const Session = require('./Session');
const Attempt = require('./Attempt');
const { ACTIVITIES } = require('../shared/practiceCatalog');
const { summarizeActivityLevels } = require('../shared/levelProgress');
const PlayReward = require('./PlayReward');
const { trophySummary, DAILY_STARS, validPlayReward, TOUCH, BALLOON } = require('../shared/trophyPolicy');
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

// Activity counts always describe speech rounds. Touch and balloon add stars only.
function activityProgress(sessions, levels) {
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
    const bucket = byActivity[s.activity];
    if (!bucket) continue;

    bucket.sessionsCount += 1;
    if (!s.partial) bucket.completedCount += 1;
    bucket.totalPracticed += s.practiced || 0;
    bucket.totalCorrect += s.correct || 0;
    bucket.starsEarned += s.stars || 0;
    if (s.endedAt && (!bucket.lastPlayedAt || s.endedAt > bucket.lastPlayedAt)) {
      bucket.lastPlayedAt = s.endedAt;
    }
  }

  for (const bucket of Object.values(byActivity)) {
    bucket.accuracyPercent = bucket.totalPracticed > 0
      ? Math.round((bucket.totalCorrect / bucket.totalPracticed) * 100)
      : 0;
  }

  return Object.values(byActivity);
}

// Restored pages can overlap. Keep the first copy just like an insert with
// ignoreDuplicates. Speech sessions and play receipts have separate ID spaces.
function childRounds(rows, childId) {
  const seen = new Set();
  return rows.filter((row) => {
    if (!row || (childId && row.childId !== childId)) return false;
    if (!row.clientId) return true;
    if (seen.has(row.clientId)) return false;
    seen.add(row.clientId);
    return true;
  });
}

function summarizeHistory(history = [], now = Date.now(), options = {}) {
  const { tzOffsetMinutes = 0, childId } = options;
  const sessions = childRounds(history, childId);
  const playRewards = childRounds((options.playRewards ?? []).filter(validPlayReward), childId);
  const levels = levelMap(sessions, options);
  const activities = activityProgress(sessions, levels);
  const trophies = trophySummary({ sessions, playRewards, childId, now, tzOffsetMinutes });
  const playStars = {};
  let totalStars = activities.reduce((sum, row) => sum + row.starsEarned, 0);
  for (const play of playRewards) {
    const activity = play.mode === TOUCH ? ACTIVITIES.COLOUR_MATCHING : BALLOON;
    playStars[activity] = (playStars[activity] || 0) + play.stars;
    totalStars += play.stars;
  }
  const progress = {
    totalStars,
    todayStars: trophies.today,
    playStars,
    trophies,
    dailyMilestoneStars: DAILY_STARS,
    milestoneReachedToday: trophies.today >= DAILY_STARS,
    totalSessions: sessions.length,
    levels,
    activities,
    recentSessions: sessions.slice(0, 10)
  };
  return { sessions, playRewards, progress };
}

// The games API exposes totals and a short recent list. Full speech history
// is only needed inside analytics and has its own paginated sync endpoint.
function computeChildProgress(sessions, now, options) {
  return summarizeHistory(sessions, now, options).progress;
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
  const [{ sessions, attempts }, playRewards] = await Promise.all([
    loadProgress(guardianId, childId), PlayReward.findForChild(guardianId, childId)
  ]);
  const progress = computeChildProgress(sessions, now, { ...options, childId, attempts, playRewards });
  return { childId, playRewards, ...progress };
}

module.exports = {
  activityProgress,
  summarizeHistory,
  startOfDayWithOffset,
  computeChildProgress,
  getLevelsForChild,
  getProgressForChild
};
