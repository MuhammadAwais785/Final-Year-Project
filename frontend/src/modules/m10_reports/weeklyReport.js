import { computeDashboardStats, evaluateGoalsProgress, summarizeHintHotspots } from '../m09_dashboard/dashboardStats';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Builds a single-child period report (M-10, BR-19).
 * Defaults to 7 days (`periodDays = 7`) for backward compatibility with weekly summary callers.
 */
export function buildWeeklyReport({
  child,
  sessions = [],
  attempts = [],
  goals = [],
  rewards,
  periodDays = 7,
  now = Date.now(),
}) {
  if (periodDays === 7) {
    const stats = computeDashboardStats({ sessions, attempts, goals, rewards, now });
    const accuracyPercent = stats.weeklyPracticed > 0
      ? Math.round((stats.weeklyCorrect / stats.weeklyPracticed) * 100)
      : 0;

    return {
      childName: child?.name || '',
      generatedAt: now,
      periodDays: 7,
      sessionsCount: stats.weeklySessionsCount,
      minutes: stats.weeklyMinutes,
      practiced: stats.weeklyPracticed,
      correct: stats.weeklyCorrect,
      accuracyPercent,
      starsEarned: stats.weeklyStars,
      totalStars: stats.totalStars,
      goalProgress: stats.goalProgress,
      topHintedPrompts: stats.topHintedPrompts,
    };
  }

  const cutoff = now - periodDays * DAY_MS;
  const inRange = sessions.filter((s) => (s.endedAt || s.startedAt || 0) >= cutoff);
  const practiced = inRange.reduce((sum, s) => sum + (s.practiced || 0), 0);
  const correct = inRange.reduce((sum, s) => sum + (s.correct || 0), 0);
  const minutes = Math.round(
    inRange.reduce((sum, s) => sum + Math.max(0, (s.endedAt || 0) - (s.startedAt || 0)), 0) / 60000,
  );
  const starsEarned = inRange.reduce((sum, s) => sum + (s.stars || 0), 0);
  const accuracyPercent = practiced > 0 ? Math.round((correct / practiced) * 100) : 0;

  return {
    childName: child?.name || '',
    generatedAt: now,
    periodDays,
    sessionsCount: inRange.length,
    minutes,
    practiced,
    correct,
    accuracyPercent,
    starsEarned,
    totalStars: rewards?.totalStars ?? 0,
    goalProgress: evaluateGoalsProgress({ goals, weeklySessions: inRange, todayMinutes: 0 }),
    topHintedPrompts: summarizeHintHotspots(attempts),
  };
}

/**
 * Formats a report as a plain-text summary for Share.share() (CON-6 non-diagnostic note included).
 */
export function formatWeeklyReportText(report, language = 'en') {
  if (language === 'ur') {
    return [
      `ہفتہ وار رپورٹ — ${report.childName}`,
      `سیشن: ${report.sessionsCount}`,
      `کل وقت: ${report.minutes} منٹ`,
      `درست الفاظ: ${report.correct}/${report.practiced} (${report.accuracyPercent}%)`,
      `ہفتہ وار ستارے: ${report.starsEarned} (کل: ${report.totalStars})`,
      '',
      'یہ خلاصہ صرف مشق کی پیش رفت دکھاتا ہے — یہ طبی تشخیص نہیں ہے۔',
    ].join('\n');
  }

  return [
    `Weekly Progress Report — ${report.childName}`,
    `Sessions: ${report.sessionsCount}`,
    `Practice time: ${report.minutes} min`,
    `Correct words: ${report.correct}/${report.practiced} (${report.accuracyPercent}%)`,
    `Stars earned this week: ${report.starsEarned} (Total: ${report.totalStars})`,
    '',
    'This report shows practice progress only — it is not a medical diagnosis.',
  ].join('\n');
}
