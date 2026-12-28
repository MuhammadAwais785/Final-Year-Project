import { computeDashboardStats, summarizeHintHotspots } from '../src/modules/m09_dashboard/dashboardStats';
import { buildWeeklyReport, formatWeeklyReportText } from '../src/modules/m10_reports/weeklyReport';
import { GOAL_TYPES } from '../src/modules/m01_onboarding/goals';

describe('M-09 Dashboard stats & M-10 Weekly reports', () => {
  const now = new Date('2026-11-28T10:00:00Z').getTime();
  const sessions = [
    {
      clientId: 's1',
      childId: 'c1',
      activity: 'object_naming',
      startedAt: now - 5 * 60000,
      endedAt: now,
      stars: 6,
      practiced: 3,
      correct: 3,
      partial: false,
    },
    {
      clientId: 's2',
      childId: 'c1',
      activity: 'colour_matching',
      startedAt: now - 2 * 24 * 60 * 60000 - 3 * 60000,
      endedAt: now - 2 * 24 * 60 * 60000,
      stars: 3,
      practiced: 3,
      correct: 2,
      partial: false,
    },
    {
      clientId: 's-old',
      childId: 'c1',
      activity: 'object_naming',
      startedAt: now - 10 * 24 * 60 * 60000,
      endedAt: now - 10 * 24 * 60 * 60000 + 4 * 60000,
      stars: 4,
      practiced: 2,
      correct: 2,
      partial: false,
    },
  ];

  const attempts = [
    { sessionClientId: 's1', promptId: 'apple', status: 'recognized', score: 90, hintLevel: 0, at: now },
    { sessionClientId: 's2', promptId: 'blue', status: 'incorrect', score: 40, hintLevel: 1, at: now - 1 },
    { sessionClientId: 's2', promptId: 'blue', status: 'recognized', score: 75, hintLevel: 2, at: now },
    { sessionClientId: 's2', promptId: 'red', status: 'recognized', score: 85, hintLevel: 1, at: now },
  ];

  const goals = [
    { id: 'g1', type: GOAL_TYPES.WEEKLY_WORDS, target: 10 },
    { id: 'g2', type: GOAL_TYPES.DAILY_MINUTES, target: 10 },
  ];

  test('computes weekly sessions, minutes, stars, goals progress, hint hotspots, levels, and stress overview', () => {
    const passingSound = [1, 2, 3].map((i) => ({
      clientId: `snd-${i}`,
      childId: 'c1',
      activity: 'sound_imitation',
      level: 1,
      startedAt: now - i * 60000,
      endedAt: now - i * 60000 + 30000,
      stars: 6,
      practiced: 3,
      correct: 3,
      partial: false,
    }));

    const stats = computeDashboardStats({
      childId: 'c1',
      sessions: [...sessions, ...passingSound],
      attempts,
      goals,
      stressSummaries: [{ clientId: 'st1', avgStress: 0.65, peakStress: 0.85, at: now }],
      rewards: { totalStars: 13, todayStars: 6 },
      now,
    });

    expect(stats.totalStars).toBe(13);
    expect(stats.weeklySessionsCount).toBe(5);
    expect(stats.weeklyMinutes).toBe(10);
    expect(stats.todayMinutes).toBe(6);
    expect(stats.weeklyCorrect).toBe(14);
    // Only apple, blue and red have recognised prompt records, including hints.
    expect(stats.goalProgress[0]).toMatchObject({ current: 3, target: 10, percent: 30 });
    expect(stats.goalProgress[1]).toMatchObject({ current: 6, target: 10, percent: 60 });
    expect(stats.recentSessions[0].clientId).toBe('s1');
    expect(summarizeHintHotspots(attempts)[0]).toEqual({ promptId: 'blue', hints: 2, attempts: 2 });
    expect(stats.activityLevels.find((a) => a.activity === 'sound_imitation')).toMatchObject({
      activity: 'sound_imitation',
      level: 1,
      unlocked: [1],
      mastered: 0,
    });
    expect(stats.stressOverview).toEqual({
      weeklyCount: 1,
      latestAvgStress: 65,
      latestPeakStress: 85,
    });
  });

  test.each([14, 30])('a %i-day summary retains the actual daily and weekly goal windows', (periodDays) => {
    const report = buildWeeklyReport({ child: { name: 'Ali' }, sessions, attempts, goals, periodDays, now });
    expect(report.correct).toBe(7);
    expect(report.goalProgress.map(({ current }) => current)).toEqual([3, 5]);
    expect(formatWeeklyReportText(report, 'en')).toContain(`${periodDays}-Day Progress Report`);
    expect(formatWeeklyReportText(report, 'ur')).toContain(`پچھلے ${periodDays} دنوں`);
  });

  test('builds and formats weekly report in English and Urdu', () => {
    const report = buildWeeklyReport({
      child: { name: 'Ali' },
      sessions,
      attempts,
      goals,
      rewards: { totalStars: 13, todayStars: 6 },
      now,
    });

    // Only three questions have identifiable answers. The blue retry is one question.
    expect(report).toMatchObject({ practiced: 6, scored: 3, matched: 3, accuracyPercent: 100 });
    expect(formatWeeklyReportText(report, 'ur')).toContain('3/3 (100%)');
    expect(report.starsEarned).toBe(9);
    expect(formatWeeklyReportText(report, 'en')).toContain('Weekly Progress Report — Ali');
    expect(formatWeeklyReportText(report, 'ur')).toContain('ہفتہ وار رپورٹ — Ali');
  });
});
