import { DAY_MS } from '../../../../backend/src/shared/goalPolicy';
import { ACTIVITIES, LEVELS } from '../../../../backend/src/shared/practiceCatalog';
import { validPlayReward } from '../../../../backend/src/shared/trophyPolicy';
import { accuracy, SPEECH_STATUSES } from '../../../../backend/src/shared/speechScoring';
import { moodTimeline } from '../../../../backend/src/shared/moodPolicy';
import { vocabularyTrend } from '../../../../backend/src/shared/learningHistory';
import { compareBaselines } from '../m01_onboarding/baselineAnalysis';
import { promptName } from '../m09_dashboard/progressLabels';
import { activityStats } from '../m09_dashboard/activityStats';
import { periodSnapshot } from './weeklyReport';

export const defaultSections = { summary: true, words: true, goals: true, baseline: true, mood: false };
const validCount = (n) => Number.isSafeInteger(n) && n >= 0;
const validResult = (row) => row && validCount(row.scored) && validCount(row.matched) && row.matched <= row.scored;
const knownActivities = new Set(Object.values(ACTIVITIES));
const distinct = (rows) => Array.from(new Map(rows.map((r) => [r.clientId, r])).values());

function validArchive(row) {
  if (row.counts && (!validResult(row.counts) || row.counts.scored > row.practiced)) return false;
  if (row.outcomes == null) return true;
  return Array.isArray(row.outcomes) && row.outcomes.every((item) =>
    validResult(item) && typeof item.id === 'string' && item.scored <= row.practiced);
}

// Discard invalid rows individually. Only counts of exclusions leave this function.
export function prepareReport(records, child, periodDays, now = Date.now()) {
  const childId = child._id;
  if (!childId || records.childId !== childId) throw new Error('Report profile changed');
  if (![7, 14, 30].includes(periodDays)) throw new Error('Invalid report period');
  let skipped = 0;
  function select(list, accept) {
    return (list || []).filter((row) => {
      if (row && accept(row)) return true;
      skipped++;
      return false;
    });
  }
  const valid = (s) => s.childId === childId && typeof s.clientId === 'string' && s.clientId &&
    knownActivities.has(s.activity) && validCount(s.practiced) &&
    validCount(s.startedAt) && validCount(s.endedAt) && s.startedAt <= s.endedAt && s.endedAt <= now &&
    (s.stars == null || validCount(s.stars)) && (s.level == null || LEVELS.includes(s.level)) &&
    (s.correct == null || (validCount(s.correct) && s.correct <= s.practiced));
  const sessions = distinct(select(records.sessions, valid));
  const ids = new Set(sessions.map((s) => s.clientId));
  const attempts = select(records.attempts, (a) => ids.has(a.sessionClientId) &&
    (!a.childId || a.childId === childId) && typeof a.promptId === 'string' &&
    validCount(a.at) && SPEECH_STATUSES.includes(a.status));
  const reportArchive = distinct(select(records.reportArchive, (s) => valid(s) && validArchive(s)));
  const playRewards = distinct(select(records.playRewards, (r) => r.childId === childId && validPlayReward(r) && r.endedAt <= now));
  const { report, stats } = periodSnapshot({ ...records, child, sessions, playRewards, attempts, reportArchive, periodDays, now });
  const start = now - periodDays * DAY_MS;
  const inRange = (row) => row.endedAt >= start && row.endedAt <= now;
  const played = stats.receipts.filter(inRange);
  const pending = [...sessions, ...played].some((s) => inRange(s) && s.synced === false);
  const activity = activityStats(stats, periodDays, 'all');
  const incompleteTiming = played.some((r) => !Number.isFinite(r.durationMs));
  // Show the same sessions and active time in the chart, PDF and shared text.
  // Touch and balloon games contribute time and stars, never speech scores.
  const daily = new Map(report.practice.daily.map((day) => [day.day, { ...day }]));
  for (const row of played) {
    const point = daily.get(new Date(row.endedAt).setHours(0, 0, 0, 0));
    point.sessions++;
    point.duration += row.durationMs ?? 0;
    point.minutes = point.duration / 60000;
  }
  const days = [...daily.values()];
  const practice = { ...report.practice, sessions: activity.rows.length, daily: days,
    activeDays: days.filter((point) => point.sessions).length, duration: activity.total,
    minutes: activity.total == null ? null : Math.round(activity.total / 60000) };
  return { report: { ...report, practice, sessionsCount: practice.sessions, minutes: practice.minutes },
    stats, activity, start, skipped, pending, incompleteTiming, observations: records.observations === true,
    empty: !practice.sessions };
}

function wordRows(events, start) {
  const list = new Map();
  for (const item of events) {
    if (!item.word || item.at < start) continue;
    const key = item.word + '/' + (item.language || 'unknown');
    const row = list.get(key) || {
      en: promptName(item.id, 'en'), ur: promptName(item.id, 'ur'),
      language: ['en', 'ur'].includes(item.language) ? item.language : 'unknown', scored: 0, matched: 0,
      clarityCount: 0, clarityTotal: 0,
    };
    row.scored += item.scored;
    row.matched += item.matched;
    if (validCount(item.clarityCount) && item.clarityTotal >= 0 && item.clarityTotal <= 100 * item.clarityCount &&
        Number.isFinite(item.clarityTotal)) {
      row.clarityCount += item.clarityCount;
      row.clarityTotal += item.clarityTotal;
    }
    list.set(key, row);
  }
  return [...list.values()].map(({ clarityCount, clarityTotal, ...row }) => ({ ...row, percent: accuracy(row),
    clarity: clarityCount ? Math.round(clarityTotal / clarityCount) : null,
    group: !row.scored ? 'unscored' : !row.matched ? 'review' : row.matched < row.scored ? 'mixed' : 'consistent',
  })).sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101) || a.en.localeCompare(b.en));
}

function comparison(stats, screenings) {
  const rows = screenings.filter((r) => r.childId === stats.childId && new Date(r.completedAt).getTime() <= stats.now);
  const first = rows[rows.length - 1];
  const pair = compareBaselines(rows.length > 1 ? [rows[0], first] : rows);
  const results = stats.activityLevels.flatMap(({ activity, level }) => {
    const dayOne = stats.firstLevels[activity];
    return dayOne ? [{ activity, at: dayOne.at, first: dayOne.level, level, change: level - dayOne.level }] : [];
  });
  return {
    levels: results, first: (pair.previous || pair.latest)?.score ?? null,
    latest: pair.previous ? pair.latest?.score : null, change: pair.differentAttempts ? null : pair.change,
    firstAt: first && new Date(first.completedAt).getTime(), latestAt: rows[0] && new Date(rows[0].completedAt).getTime(),
  };
}

// The renderer receives a projection of the chosen sections, never the underlying records.
export function compileReport(source, { child, language, sections, screenings = [], incomplete }) {
  const { report, stats, start, skipped, pending, empty } = source;
  if (empty || child._id !== stats.childId) throw new Error('No report data');
  if (!Object.keys(defaultSections).some((key) => sections[key])) throw new Error('No sections selected');
  if (sections.mood && !source.observations) throw Object.assign(new Error('Permission required'), { code: 'CONSENT' });
  const end = stats.now;
  const result = {
    name: child.name, age: child.age, language, start, end, days: report.periodDays,
    incomplete: !!(skipped || pending || incomplete), skipped,
  };
  if (sections.summary) {
    const { activity } = source;
    const times = new Map(activity.daily);
    result.summary = {
      stars: report.starsEarned, accuracy: report.accuracyPercent, total: activity.total,
      completed: activity.completed.length, sessions: activity.rows.length,
      scored: report.scored, matched: report.matched, independent: report.independent,
      log: activity.rows.map(({ at, game, duration, stars, counts: scores }) =>
        ({ at, game, duration, stars, score: scores && accuracy(scores) })),
      games: activity.games,
      daily: report.practice.daily.filter((d) => d.sessions).map(({ day, sessions, stars, scored, matched }) =>
        ({ at: day, time: times.get(day), sessions, stars, scored, matched })),
    };
  }
  if (sections.words) {
    result.words = wordRows(stats.events, start);
    result.newWords = report.newWords;
    result.growth = vocabularyTrend(stats.events, { now: end, days: report.periodDays }).buckets
      .map(({ start: from, end: to, learned }) => ({ from, to, learned }));
  }
  if (sections.goals) {
    result.goals = stats.goalProgress.map(({ goal, current, target, percent, status, weeksMet }) => ({
      title: goal.plan?.title, type: goal.type, skill: goal.skill, weeks: goal.plan?.weeks,
      current, target, percent, weeksMet, status: status || (percent === 100 ? 'completed' : 'active'),
    }));
    result.badges = stats.goalBadges.filter((row) => row.at >= start).map(({ goal, at }) =>
      ({ title: goal.plan?.title, type: goal.type, skill: goal.skill, at }));
  }
  if (sections.baseline) result.baseline = comparison(stats, screenings);
  if (sections.mood) {
    const timeline = moodTimeline({ childId: stats.childId, history: stats.history, playRewards: stats.receipts,
      summaries: stats.summaries, breaks: stats.breakHistory, start, end });
    result.mood = {
      shares: timeline.shares, monitored: timeline.monitored, breaks: timeline.breaks,
      episodes: timeline.rows.reduce((sum, row) => sum + row.episodes, 0),
      rows: timeline.rows.filter((r) => r.shares || r.breaks).map(({ at, game, shares, breaks, stressBreaks, episodes }) =>
        ({ at, game, shares, breaks, stressBreaks, episodes })),
    };
  }
  return result;
}
