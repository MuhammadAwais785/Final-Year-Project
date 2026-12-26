const GameProgress = require('../models/GameProgress');
const { namedBySkill } = require('./practiceSkills');
const { badRequest } = require('../utils/httpError');

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const PERIOD_DAYS = {
  '7d': 7,
  '14d': 14,
  '30d': 30
};

const NON_DIAGNOSTIC_DISCLAIMER = {
  en: 'This summary shows practice progress and derived mood indicators only. It is not a medical diagnosis.',
  ur: 'یہ خلاصہ صرف مشق کی پیش رفت اور موڈ کے اشارے دکھاتا ہے۔ یہ طبی تشخیص نہیں ہے۔'
};

function sessionDurationMs(session) {
  const start = Number(session?.startedAt);
  const end = Number(session?.endedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return end - start;
}

function parseTimestampParam(value) {
  if (typeof value === 'number') return value;
  const raw = String(value || '').trim();
  if (!raw) return NaN;
  if (/^\d+$/.test(raw)) return Number(raw);
  return Date.parse(raw);
}

function resolvePeriod({ period = '7d', from, to, now = Date.now() } = {}) {
  const key = String(period || '7d');
  if (key === 'custom') {
    const startAt = parseTimestampParam(from);
    const endAt = parseTimestampParam(to);
    if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) {
      throw badRequest('Custom period requires valid from and to dates');
    }
    if (endAt < startAt) {
      throw badRequest('Report end date cannot be before start date');
    }
    if (endAt - startAt > 366 * DAY_MS) {
      throw badRequest('Custom report range cannot exceed 366 days');
    }
    const span = Math.max(DAY_MS, endAt - startAt);
    return {
      period: 'custom',
      startAt,
      endAt,
      prevStartAt: startAt - span,
      prevEndAt: startAt
    };
  }

  const days = PERIOD_DAYS[key];
  if (!days) {
    throw badRequest("period must be one of '7d', '14d', '30d', or 'custom'");
  }
  const span = days * DAY_MS;
  return {
    period: key,
    startAt: now - span,
    endAt: now,
    prevStartAt: now - span * 2,
    prevEndAt: now - span
  };
}

function evaluateGoalsProgress({ goals = [], periodSessions = [], attempts = [], todayMinutes = 0 }) {
  const wordsCorrect = periodSessions.reduce((sum, s) => sum + (s.correct || 0), 0);
  const named = namedBySkill(periodSessions, attempts);

  return goals.map((goal) => {
    if (goal.type === 'weekly_words') {
      const target = goal.target || 1;
      return {
        goal,
        current: wordsCorrect,
        target,
        percent: Math.min(100, Math.round((wordsCorrect / target) * 100))
      };
    }
    if (goal.type === 'daily_minutes') {
      const target = goal.target || 1;
      return {
        goal,
        current: todayMinutes,
        target,
        percent: Math.min(100, Math.round((todayMinutes / target) * 100))
      };
    }
    return {
      goal,
      current: named.get(goal.skill)?.size ?? 0,
      target: null,
      percent: null
    };
  });
}

function summarizeHintHotspots(attempts = [], limit = 5) {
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

function summarizeStressEvents(stressSummaries = [], cutoffMs = 0) {
  const sorted = [...stressSummaries]
    .filter((s) => s && typeof s === 'object')
    .sort((a, b) => (b.at || 0) - (a.at || 0));
  const inWindow = sorted.filter((s) => (s.at || 0) >= cutoffMs);
  const latest = inWindow[0] || null;

  return {
    weeklyCount: inWindow.length,
    latestAvgStress: latest ? Math.round((latest.avgStress || 0) * 100) : null,
    latestPeakStress: latest ? Math.round((latest.peakStress || 0) * 100) : null
  };
}

/**
 * Builds 8 weekly vocabulary progression buckets for the Progress dashboard chart.
 */
function computeVocabularyGrowth(sessions = [], now = Date.now(), weeks = 8) {
  const buckets = [];
  for (let idx = weeks - 1; idx >= 0; idx--) {
    const endAt = now - idx * WEEK_MS;
    const startAt = endAt - WEEK_MS;
    const inBucket = sessions.filter((s) => {
      const ts = s.endedAt || s.startedAt || 0;
      return ts > startAt && ts <= endAt;
    });
    buckets.push({
      weekLabel: `W${weeks - idx}`,
      startAt,
      endAt,
      wordsCorrect: inBucket.reduce((sum, s) => sum + (s.correct || 0), 0),
      sessionsCount: inBucket.length,
      starsEarned: inBucket.reduce((sum, s) => sum + (!s.partial ? (s.stars || 0) : 0), 0)
    });
  }
  return buckets;
}

/**
 * Computes single-child M-09 Parent Dashboard analytics (BR-19, CON-6).
 */
function computeDashboardStats({
  child,
  sessions = [],
  attempts = [],
  goals = [],
  stressSummaries = [],
  breakEvents = [],
  latestBaseline = null,
  now = Date.now(),
  tzOffsetMinutes = 0
}) {
  const progress = GameProgress.computeChildProgress(sessions, now, { tzOffsetMinutes, latestBaseline, language: child?.language });
  const weekCutoff = now - WEEK_MS;
  const dayStart = GameProgress.startOfDayWithOffset(now, tzOffsetMinutes);

  const sorted = sessions.filter((s) => (s.endedAt || s.startedAt) <= now)
    .sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0));
  const weekly = sorted.filter((s) => (s.endedAt || s.startedAt || 0) >= weekCutoff);
  const today = sorted.filter((s) => (s.endedAt || s.startedAt || 0) >= dayStart);

  const weeklyMinutes = Math.round(weekly.reduce((sum, s) => sum + sessionDurationMs(s), 0) / 60000);
  const todayMinutes = Math.floor(today.reduce((sum, s) => sum + sessionDurationMs(s), 0) / 60000);
  const weeklyPracticed = weekly.reduce((sum, s) => sum + (s.practiced || 0), 0);
  const weeklyCorrect = weekly.reduce((sum, s) => sum + (s.correct || 0), 0);
  const weeklyStars = weekly.reduce((sum, s) => sum + (!s.partial ? (s.stars || 0) : 0), 0);
  const weeklyAccuracyPercent = weeklyPracticed > 0
    ? Math.round((weeklyCorrect / weeklyPracticed) * 100)
    : 0;

  const weeklySessionIds = new Set(weekly.map((s) => s.clientId));
  const weeklyAttempts = attempts.filter((a) => weeklySessionIds.has(a.sessionClientId));
  const weeklyBreaks = breakEvents.filter((b) => (b.startedAt || 0) >= weekCutoff);
  const activeAlertsCount = breakEvents.filter((b) => b.acknowledgedAt === null).length;

  return {
    child: child
      ? { id: child.id, name: child.name, age: child.age, language: child.language, avatar: child.avatar }
      : null,
    totalStars: progress.totalStars,
    todayStars: progress.todayStars,
    dailyMilestoneStars: progress.dailyMilestoneStars,
    milestoneReachedToday: progress.milestoneReachedToday,
    weekly: {
      sessionsCount: weekly.length,
      minutes: weeklyMinutes,
      practiced: weeklyPracticed,
      correct: weeklyCorrect,
      accuracyPercent: weeklyAccuracyPercent,
      stars: weeklyStars
    },
    todayMinutes,
    goalProgress: evaluateGoalsProgress({ goals, periodSessions: weekly, attempts: weeklyAttempts, todayMinutes }),
    activityLevels: progress.activities,
    vocabularyGrowth: computeVocabularyGrowth(sorted, now, 8),
    topHintedPrompts: summarizeHintHotspots(weeklyAttempts.length > 0 ? weeklyAttempts : attempts),
    levels: progress.levels,
    stressOverview: summarizeStressEvents(stressSummaries, weekCutoff),
    breakOverview: {
      weeklyCount: weeklyBreaks.length,
      activeAlertsCount,
      recentBreaks: breakEvents.slice(0, 5)
    },
    latestBaseline,
    recentSessions: sorted.slice(0, 5),
    disclaimer: NON_DIAGNOSTIC_DISCLAIMER
  };
}

function formatReportText(report, lang = 'en') {
  const childName = report.child?.name || 'Child';
  if (lang === 'ur') {
    return [
      `پیش رفت کی رپورٹ — ${childName}`,
      `سیشن: ${report.summary.sessionsCount}`,
      `کل وقت: ${report.summary.minutes} منٹ`,
      `درست الفاظ: ${report.summary.correct}/${report.summary.practiced} (${report.summary.accuracyPercent}%)`,
      `حاصل کردہ ستارے: ${report.summary.starsEarned} (کل: ${report.summary.totalStars})`,
      `پُرسکون وقفے: ${report.breaksCount}`,
      '',
      NON_DIAGNOSTIC_DISCLAIMER.ur
    ].join('\n');
  }

  return [
    `Progress Report — ${childName}`,
    `Sessions: ${report.summary.sessionsCount}`,
    `Practice time: ${report.summary.minutes} min`,
    `Correct words: ${report.summary.correct}/${report.summary.practiced} (${report.summary.accuracyPercent}%)`,
    `Stars earned: ${report.summary.starsEarned} (Total: ${report.summary.totalStars})`,
    `Calming breaks: ${report.breaksCount}`,
    '',
    NON_DIAGNOSTIC_DISCLAIMER.en
  ].join('\n');
}

/**
 * Builds an M-10 period report for a single child with previous-period comparisons and formatted text.
 */
function buildPeriodReport({
  child,
  latestBaseline = null,
  sessions = [],
  attempts = [],
  goals = [],
  stressSummaries = [],
  breakEvents = [],
  period = '7d',
  from,
  to,
  lang = 'en',
  now = Date.now(),
  tzOffsetMinutes = 0
}) {
  const language = lang === 'ur' ? 'ur' : 'en';
  const range = resolvePeriod({ period, from, to, now });
  const dayStart = GameProgress.startOfDayWithOffset(now, tzOffsetMinutes);

  const inRange = sessions.filter((s) => {
    const ts = s.endedAt || s.startedAt || 0;
    return ts >= range.startAt && ts <= range.endAt;
  });
  const inPrevRange = sessions.filter((s) => {
    const ts = s.endedAt || s.startedAt || 0;
    return ts >= range.prevStartAt && ts < range.prevEndAt;
  });
  // Current goals keep their own time windows, even on a longer report.
  const weekly = sessions.filter((s) => {
    const at = s.endedAt || s.startedAt;
    return at >= now - WEEK_MS && at <= now;
  });
  const today = weekly.filter((s) => (s.endedAt || s.startedAt || 0) >= dayStart);

  const { totalStars, levels } = GameProgress.computeChildProgress(sessions, now, {
    tzOffsetMinutes, latestBaseline, language: child?.language
  });
  const practiced = inRange.reduce((sum, s) => sum + (s.practiced || 0), 0);
  const correct = inRange.reduce((sum, s) => sum + (s.correct || 0), 0);
  const prevCorrect = inPrevRange.reduce((sum, s) => sum + (s.correct || 0), 0);
  const minutes = Math.round(inRange.reduce((sum, s) => sum + sessionDurationMs(s), 0) / 60000);
  const todayMinutes = Math.floor(today.reduce((sum, s) => sum + sessionDurationMs(s), 0) / 60000);
  const starsEarned = inRange.reduce((sum, s) => sum + (!s.partial ? (s.stars || 0) : 0), 0);
  const accuracyPercent = practiced > 0 ? Math.round((correct / practiced) * 100) : 0;

  const sessionIdSet = new Set(inRange.map((s) => s.clientId));
  const rangeAttempts = attempts.filter((a) => sessionIdSet.has(a.sessionClientId));
  const rangeStress = stressSummaries.filter((s) => (s.at || 0) >= range.startAt && (s.at || 0) <= range.endAt);
  const rangeBreaks = breakEvents.filter((b) => (b.startedAt || 0) >= range.startAt && (b.startedAt || 0) <= range.endAt);

  // Counts belong to the report period. Current levels reflect the full play history.
  const activityProgress = GameProgress.computeChildProgress(inRange, now, { tzOffsetMinutes }).activities
    .map((row) => ({ ...row, currentLevel: levels[row.activity].level, unlockedLevels: levels[row.activity].unlocked }));
  const topActivity = [...activityProgress].sort((a, b) => b.sessionsCount - a.sessionsCount)[0];

  const report = {
    child: child
      ? { id: child.id, name: child.name, age: child.age, language: child.language }
      : null,
    generatedAt: now,
    language,
    range: {
      period: range.period,
      startAt: range.startAt,
      endAt: range.endAt
    },
    summary: {
      sessionsCount: inRange.length,
      completedSessions: inRange.filter((s) => !s.partial).length,
      minutes,
      practiced,
      correct,
      accuracyPercent,
      starsEarned,
      totalStars,
      wordsDelta: correct - prevCorrect,
      sessionsDelta: inRange.length - inPrevRange.length
    },
    primaryFocusActivity: topActivity && topActivity.sessionsCount > 0 ? topActivity.activity : null,
    activityBreakdown: activityProgress,
    goalProgress: evaluateGoalsProgress({ goals, periodSessions: weekly, attempts, todayMinutes }),
    topHintedPrompts: summarizeHintHotspots(rangeAttempts),
    stressOverview: summarizeStressEvents(rangeStress, range.startAt),
    breaksCount: rangeBreaks.length,
    disclaimer: NON_DIAGNOSTIC_DISCLAIMER
  };

  report.formattedText = formatReportText(report, language);
  return report;
}

module.exports = {
  NON_DIAGNOSTIC_DISCLAIMER,
  resolvePeriod,
  evaluateGoalsProgress,
  summarizeHintHotspots,
  computeVocabularyGrowth,
  computeDashboardStats,
  buildPeriodReport,
  formatReportText
};
