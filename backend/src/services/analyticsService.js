const { activeEpisodes } = require('../shared/interventionPolicy');
const GameProgress = require('../models/GameProgress');
const { clarityAttempts, sessionDurationMs } = require('../shared/practiceHistory');
const { emptySpeechScores, addSpeechScores, accuracy, formatAccuracy } = require('../shared/speechScoring');
const { createProgressTracker } = require('../shared/goalProgress');
const { learningHistory, vocabularyEvents, wordsLearned, soundAccuracy, firstLevels } = require('../shared/learningHistory');
const { evaluate: evaluateGoalsProgress, vocabularyByRound, badges } = createProgressTracker(require('../models/skillPrompts'));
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

function distinctWords(sessions, vocabulary) {
  const words = new Set();
  for (const session of sessions) {
    for (const word of vocabulary.get(session.clientId) ?? []) words.add(word);
  }
  return words.size;
}

// Count distinct independently answered words per week, not reward totals.
function computeVocabularyGrowth(sessions = [], now = Date.now(), weeks = 8, attempts = [], events) {
  const learned = events || vocabularyEvents(learningHistory({ sessions, attempts, now }));
  const vocabulary = vocabularyByRound(sessions, attempts, now);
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
      wordsCorrect: distinctWords(inBucket, vocabulary),
      newWords: wordsLearned(learned, startAt + 1, endAt),
      sessionsCount: inBucket.length,
      starsEarned: inBucket.reduce((sum, s) => sum + (s.stars || 0), 0)
    });
  }
  return buckets;
}

function periodAnswers(sessions, scoreIndex) {
  const totals = { practiced: 0, correct: 0, ...emptySpeechScores() };
  for (const session of sessions) {
    totals.practiced += session.practiced || 0;
    totals.correct += session.correct || 0;
    addSpeechScores(totals, scoreIndex.get(session.clientId));
  }
  return { ...totals, accuracyPercent: accuracy(totals) };
}

// Only the speech rounds have already been filtered to the report period.
function periodStars(rounds, playRewards, start, end) {
  const speech = rounds.reduce((sum, row) => sum + (row.stars || 0), 0);
  return playRewards.reduce((sum, row) =>
    row.endedAt >= start && row.endedAt <= end ? sum + row.stars : sum, speech);
}

/**
 * Computes single-child M-09 Parent Dashboard analytics (BR-19, CON-6).
 */
function computeDashboardStats({
  child,
  sessions: history = [],
  playRewards: receipts = [],
  attempts = [],
  goals = [],
  stressSummaries = [],
  breakEvents = [],
  latestBaseline = null,
  previousGoals = [],
  now = Date.now(),
  tzOffsetMinutes = 0
}) {
  const { sessions, playRewards, progress, scoreIndex } = GameProgress.summarizeHistory(history, now, {
    tzOffsetMinutes, attempts, playRewards: receipts, age: child?.age, childId: child?.id
  });
  const weekCutoff = now - WEEK_MS;
  const dayStart = GameProgress.startOfDayWithOffset(now, tzOffsetMinutes);

  const sorted = sessions.filter((s) => (s.endedAt || s.startedAt) <= now)
    .sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0));
  const weekly = sorted.filter((s) => (s.endedAt || s.startedAt || 0) >= weekCutoff);
  const today = sorted.filter((s) => (s.endedAt || s.startedAt || 0) >= dayStart);

  const weeklyMinutes = Math.round(weekly.reduce((sum, s) => sum + sessionDurationMs(s), 0) / 60000);
  const todayMinutes = Math.floor(today.reduce((sum, s) => sum + sessionDurationMs(s), 0) / 60000);
  const weeklyStars = periodStars(weekly, playRewards, weekCutoff, now);

  const weeklySessionIds = new Set(weekly.map((s) => s.clientId));
  const weeklyAttempts = attempts.filter((a) => weeklySessionIds.has(a.sessionClientId));
  const weeklyBreaks = breakEvents.filter((b) => (b.startedAt || 0) >= weekCutoff);
  const activeAlertsCount = activeEpisodes(breakEvents).length;
  const historyRows = learningHistory({ sessions: sorted, attempts, now });
  const events = vocabularyEvents(historyRows);

  return {
    child: child
      ? { id: child.id, name: child.name, age: child.age, language: child.language, avatar: child.avatar }
      : null,
    totalStars: progress.totalStars,
    trophies: progress.trophies,
    todayStars: progress.todayStars,
    dailyMilestoneStars: progress.dailyMilestoneStars,
    milestoneReachedToday: progress.milestoneReachedToday,
    weekly: {
      sessionsCount: weekly.length,
      minutes: weeklyMinutes,
      ...periodAnswers(weekly, scoreIndex),
      stars: weeklyStars
    },
    todayMinutes,
    goalProgress: evaluateGoalsProgress({ goals, sessions: sorted, attempts, now, tzOffsetMinutes }),
    activityLevels: progress.activities,
    updatedAt: now,
    firstLevels: firstLevels(historyRows),
    goalBadges: badges([...previousGoals, ...goals], historyRows, now, tzOffsetMinutes),
    soundAccuracy: soundAccuracy(events, now - 30 * DAY_MS, now),
    vocabularyGrowth: computeVocabularyGrowth(sorted, now, 8, attempts, events),
    clarity: clarityAttempts(weekly, weeklyAttempts),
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
      `مشق کے سوالات: ${report.summary.practiced}`,
      `جانچے گئے جوابات میں درست: ${formatAccuracy(report.summary)}`,
      `بغیر مدد کے درست جواب: ${report.summary.independent}`,
      `نئے الفاظ: ${report.summary.newWords}`,
      `درست جواب کے قریب: ${report.summary.partialMatches}`,
      `حاصل کردہ ستارے: ${report.summary.starsEarned} (کل: ${report.summary.totalStars})`,
      ...(report.breaksCount == null ? [] : [`پُرسکون وقفے: ${report.breaksCount}`]),
      '',
      NON_DIAGNOSTIC_DISCLAIMER.ur
    ].join('\n');
  }

  return [
    `Progress Report — ${childName}`,
    `Sessions: ${report.summary.sessionsCount}`,
    `Practice time: ${report.summary.minutes} min`,
    `Questions practised: ${report.summary.practiced}`,
    `Correct answers among scored questions: ${formatAccuracy(report.summary)}`,
    `Correct without help: ${report.summary.independent}`,
    `New words: ${report.summary.newWords}`,
    `Close answers: ${report.summary.partialMatches}`,
    `Stars earned: ${report.summary.starsEarned} (Total: ${report.summary.totalStars})`,
    ...(report.breaksCount == null ? [] : [`Calming breaks: ${report.breaksCount}`]),
    '',
    NON_DIAGNOSTIC_DISCLAIMER.en
  ].join('\n');
}

/**
 * Builds an M-10 period report for a single child with previous-period comparisons and formatted text.
 */
function buildPeriodReport({
  child,
  observations = true,
  includeAttempts = true,
  sessions: history = [],
  playRewards: receipts = [],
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

  const { sessions, playRewards, progress, scoreIndex } = GameProgress.summarizeHistory(history, now, {
    tzOffsetMinutes, attempts, playRewards: receipts, age: child?.age, childId: child?.id
  });
  const { totalStars, levels } = progress;
  const inRange = sessions.filter((s) => {
    const ts = s.endedAt || s.startedAt || 0;
    return ts >= range.startAt && ts <= range.endAt;
  });
  const inPrevRange = sessions.filter((s) => {
    const ts = s.endedAt || s.startedAt || 0;
    return ts >= range.prevStartAt && ts < range.prevEndAt;
  });
  const answers = periodAnswers(inRange, scoreIndex);
  const vocabulary = vocabularyByRound([...inRange, ...inPrevRange], attempts, now);
  const events = vocabularyEvents(learningHistory({ sessions, attempts, now }));
  const minutes = Math.round(inRange.reduce((sum, s) => sum + sessionDurationMs(s), 0) / 60000);
  const starsEarned = periodStars(inRange, playRewards, range.startAt, range.endAt);

  const sessionIdSet = new Set(inRange.map((s) => s.clientId));
  const rangeAttempts = attempts.filter((a) => sessionIdSet.has(a.sessionClientId));
  const rangeStress = stressSummaries.filter((s) => (s.at || 0) >= range.startAt && (s.at || 0) <= range.endAt);
  const rangeBreaks = breakEvents.filter((b) => (b.startedAt || 0) >= range.startAt && (b.startedAt || 0) <= range.endAt);

  // Counts belong to the report period. Current levels reflect the full play history.
  const activityProgress = GameProgress.activityProgress(inRange, levels, scoreIndex);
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
      playSessions: playRewards.filter((r) => r.endedAt >= range.startAt && r.endedAt <= range.endAt).length,
      completedSessions: inRange.filter((s) => !s.partial).length,
      minutes,
      ...answers,
      starsEarned,
      totalStars,
      newWords: wordsLearned(events, range.startAt, range.endAt),
      wordsDelta: distinctWords(inRange, vocabulary) - distinctWords(inPrevRange, vocabulary),
      sessionsDelta: inRange.length - inPrevRange.length
    },
    primaryFocusActivity: topActivity && topActivity.sessionsCount > 0 ? topActivity.activity : null,
    activityBreakdown: activityProgress,
    goalProgress: evaluateGoalsProgress({ goals, sessions, attempts, now, tzOffsetMinutes }),
    topHintedPrompts: summarizeHintHotspots(rangeAttempts),
    ...(includeAttempts ? { clarity: clarityAttempts(inRange, rangeAttempts) } : {}),
    ...(observations ? {
      stressOverview: summarizeStressEvents(rangeStress, range.startAt),
      breaksCount: rangeBreaks.length
    } : {}),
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
