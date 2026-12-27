const Session = require('./Session');
const { isSoundFocus } = require('../shared/soundSessions');
const Baseline = require('./Baseline');
const { isSpeech } = require('./speechBaseline');

const DAILY_MILESTONE_STARS = 10; // Matches frontend GAME.DAILY_MILESTONE_STARS
const ACTIVITY_IDS = ['object_naming', 'colour_matching', 'sound_imitation'];
const LEVELS = [1, 2, 3];
const PROMOTE_AFTER_CORRECT = 3;
const ROUND_PASS_RATIO = 0.7;

/**
 * Returns the UTC timestamp (ms) of local day start given optional timezone offset east of UTC in minutes.
 */
function startOfDayWithOffset(now, tzOffsetMinutes = 0) {
  const offsetMs = Number.isInteger(tzOffsetMinutes) ? tzOffsetMinutes * 60 * 1000 : 0;
  const shifted = new Date(now + offsetMs);
  const shiftedMidnight = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  return shiftedMidnight - offsetMs;
}

// Mirrors M-06 startingLevel. A later screening never resets played levels.
function startingLevel(activity, { latestBaseline: baseline, language } = {}) {
  if (activity !== 'sound_imitation' || baseline?.status !== 'complete' ||
      !isSpeech(baseline.checklistVersion) || baseline.checklistVersion !== `speech-v2-${language}` ||
      !Array.isArray(baseline.responses)) return LEVELS[0];
  const scored = baseline.responses.filter((r) => r.result === 'said' || r.result === 'incorrect');
  const sounds = scored.filter((r) => r.taskId.startsWith('sound_') && r.result === 'said');
  return sounds.length === 5 && scored.length >= 15 && baseline.baselineScore >= 80 ? LEVELS[1] : LEVELS[0];
}

/**
 * Mirrors frontend M-06 nextDifficulty() promotion rule (BR-14):
 * never demotes; promotes one step after 3 consecutive completed passing rounds at the current level.
 */
function deriveDifficultyFromSessions(newestFirstSessions, activity, options) {
  const history = [];
  for (let i = newestFirstSessions.length - 1; i >= 0; i--) {
    const s = newestFirstSessions[i];
    if (!s || s.partial || isSoundFocus(s) || s.activity !== activity || !s.practiced || s.practiced <= 0) continue;
    const level = LEVELS.includes(s.level) ? s.level : LEVELS[0];
    history.push({ correct: (s.correct || 0) / s.practiced >= ROUND_PASS_RATIO, level });
  }

  const currentLevel = history.length > 0 ? history[history.length - 1].level : startingLevel(activity, options);
  const unlockedSet = new Set([LEVELS[0], currentLevel]);
  history.forEach((h) => unlockedSet.add(h.level));

  let streak = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].level !== currentLevel || !history[i].correct) break;
    streak += 1;
  }

  const idx = LEVELS.indexOf(currentLevel);
  let level = currentLevel;
  if (idx < LEVELS.length - 1 && streak >= PROMOTE_AFTER_CORRECT) {
    level = LEVELS[idx + 1];
    unlockedSet.add(level);
  }

  return {
    level,
    unlocked: LEVELS.filter((l) => unlockedSet.has(l))
  };
}

/**
 * Computes single-child rewards, unlocked levels, and per-activity game progress (FR-6, FR-8, BR-14, BR-19, BR-28).
 */
function computeChildProgress(sessions = [], now = Date.now(), options = {}) {
  const { tzOffsetMinutes = 0 } = options;
  const dayStart = startOfDayWithOffset(now, tzOffsetMinutes);
  let totalStars = 0;
  let todayStars = 0;

  const levels = {};
  const byActivity = {};
  for (const id of ACTIVITY_IDS) {
    const diff = deriveDifficultyFromSessions(sessions, id, options);
    levels[id] = { level: diff.level, unlocked: diff.unlocked };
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

/**
 * Returns per-activity level badges state matching ChildHomeScreen (`{ [activity]: { level, unlocked } }`).
 */
async function getLevelsForChild(guardianId, childId, language) {
  const [sessions, latestBaseline] = await loadProgress(guardianId, childId);
  const levels = {};
  for (const id of ACTIVITY_IDS) {
    levels[id] = deriveDifficultyFromSessions(sessions, id, { language, latestBaseline });
  }
  return { childId, levels };
}

function loadProgress(guardianId, childId) {
  return Promise.all([
    Session.findAllByGuardian(guardianId, { childId }),
    Baseline.findLatestCompleted(guardianId, childId)
  ]);
}

async function getProgressForChild(guardianId, childId, now = Date.now(), options = {}) {
  const [sessions, latestBaseline] = await loadProgress(guardianId, childId);
  return {
    childId,
    ...computeChildProgress(sessions, now, { ...options, latestBaseline })
  };
}

module.exports = {
  ACTIVITY_IDS,
  DAILY_MILESTONE_STARS,
  LEVELS,
  startOfDayWithOffset,
  deriveDifficultyFromSessions,
  computeChildProgress,
  getLevelsForChild,
  getProgressForChild
};
