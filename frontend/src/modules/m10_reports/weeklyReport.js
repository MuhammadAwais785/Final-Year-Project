import { computeDashboardStats } from '../m09_dashboard/dashboardStats';
import { accuracy, practicePeriod } from '../m09_dashboard/practiceStats';

/**
 * Builds a single-child period report (M-10, BR-19).
 * Defaults to 7 days (`periodDays = 7`) for backward compatibility with weekly summary callers.
 */
export function buildWeeklyReport({
  child,
  sessions = [],
  playRewards = [],
  attempts = [],
  earlier = [],
  goals = [],
  rewards,
  periodDays = 7,
  now = Date.now(),
}) {
  // Daily and weekly targets keep their own windows when the summary period changes.
  const stats = computeDashboardStats({ sessions, playRewards, attempts, earlier, goals, rewards, now });
  const practice = periodDays === 7 ? stats.practice : practicePeriod(sessions, periodDays, now, playRewards).practice;
  return {
    childName: child?.name || '',
    generatedAt: now,
    periodDays,
    practice,
    sessionsCount: practice.sessions,
    minutes: practice.minutes,
    practiced: practice.practiced,
    correct: practice.correct,
    accuracyPercent: accuracy(practice) ?? 0,
    starsEarned: practice.stars,
    totalStars: stats.totalStars,
    goalProgress: stats.goalProgress,
    topHintedPrompts: stats.topHintedPrompts,
  };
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
      `کل وقت: ${report.minutes} منٹ`,
      `درست الفاظ: ${report.correct}/${report.practiced} (${report.accuracyPercent}%)`,
      `حاصل کردہ ستارے: ${report.starsEarned} (کل: ${report.totalStars})`,
      '',
      'یہ خلاصہ صرف مشق کی پیش رفت دکھاتا ہے — یہ طبی تشخیص نہیں ہے۔',
    ].join('\n');
  }

  return [
    days === 7 ? `Weekly Progress Report — ${report.childName}` : `${days}-Day Progress Report — ${report.childName}`,
    `Sessions: ${report.sessionsCount}`,
    `Practice time: ${report.minutes} min`,
    `Correct words: ${report.correct}/${report.practiced} (${report.accuracyPercent}%)`,
    `Stars earned: ${report.starsEarned} (Total: ${report.totalStars})`,
    '',
    'This report shows practice progress only — it is not a medical diagnosis.',
  ].join('\n');
}
