import { computeDashboardStats } from '../m09_dashboard/dashboardStats';
import { accuracy, practicePeriod } from '../m09_dashboard/practiceStats';
import { wordsLearned } from '../../../../backend/src/shared/learningHistory';
import { DAY_MS } from '../../../../backend/src/shared/goalPolicy';
import { formatAccuracy } from '../../../../backend/src/shared/speechScoring';

/**
 * Builds a single-child period report (M-10, BR-19).
 * Defaults to 7 days (`periodDays = 7`) for backward compatibility with weekly summary callers.
 */
export function buildWeeklyReport(input) {
  return periodSnapshot(input).report;
}

export function periodSnapshot({
  child,
  childId = child?._id ?? child?.id,
  reportArchive = [],
  levelArchive = [],
  sessions = [],
  playRewards = [],
  attempts = [],
  earlier = [],
  previousGoals = [],
  stressSummaries = [],
  breakEvents = [],
  age = child?.age,
  goals = [],
  rewards,
  periodDays = 7,
  now = Date.now(),
}) {
  // Daily and weekly targets keep their own windows when the summary period changes.
  const history = { attempts, reportArchive, childId };
  const stats = computeDashboardStats({ sessions, playRewards, ...history, earlier, goals, previousGoals,
    levelArchive, stressSummaries, breakEvents, age, rewards, now });
  const { practice, clarity } = periodDays === 7 ? stats : practicePeriod(sessions, periodDays, now, playRewards, history);
  const report = {
    childName: child?.name || '',
    generatedAt: now,
    newWords: wordsLearned(stats.events, now - periodDays * DAY_MS, now),
    periodDays,
    practice,
    clarity,
    sessionsCount: practice.sessions,
    minutes: practice.minutes,
    practiced: practice.practiced,
    correct: practice.correct,
    scored: practice.scored,
    matched: practice.matched,
    independent: practice.independent,
    partialMatches: practice.partialMatches,
    accuracyPercent: accuracy(practice),
    starsEarned: practice.stars,
    totalStars: stats.totalStars,
    goalProgress: stats.goalProgress,
    topHintedPrompts: stats.topHintedPrompts,
  };
  return { report, stats };
}

/**
 * Formats a report as a plain-text summary for Share.share() (CON-6 non-diagnostic note included).
 */
export function formatWeeklyReportText(report, language = 'en') {
  const days = report.periodDays || 7;
  if (language === 'ur') {
    return [
      days === 7 ? `ہفتہ وار رپورٹ — ${report.childName}` : `پچھلے ${days} دنوں کی رپورٹ — ${report.childName}`,
      `سیشن: ${report.sessionsCount}`,
      report.minutes == null ? 'وقت درج نہیں ہوا۔' : `کل وقت: ${report.minutes} منٹ`,
      `مشق کے سوالات: ${report.practiced}`,
      `جانچے گئے جوابات میں درست: ${formatAccuracy(report)}`,
      `بغیر مدد کے درست جواب: ${report.independent}`,
      `نئے الفاظ: ${report.newWords}`,
      `درست جواب کے قریب: ${report.partialMatches}`,
      `حاصل کردہ ستارے: ${report.starsEarned} (کل: ${report.totalStars})`,
      '',
      'یہ خلاصہ صرف مشق کی پیش رفت دکھاتا ہے — یہ طبی تشخیص نہیں ہے۔',
    ].join('\n');
  }

  return [
    days === 7 ? `Weekly Progress Report — ${report.childName}` : `${days}-Day Progress Report — ${report.childName}`,
    `Sessions: ${report.sessionsCount}`,
    report.minutes == null ? 'Practice time was not recorded.' : `Practice time: ${report.minutes} min`,
    `Questions practised: ${report.practiced}`,
    `Correct answers among scored questions: ${formatAccuracy(report)}`,
    `Correct without help: ${report.independent}`,
    `New words: ${report.newWords}`,
    `Close answers: ${report.partialMatches}`,
    `Stars earned: ${report.starsEarned} (Total: ${report.totalStars})`,
    '',
    'This report shows practice progress only — it is not a medical diagnosis.',
  ].join('\n');
}
