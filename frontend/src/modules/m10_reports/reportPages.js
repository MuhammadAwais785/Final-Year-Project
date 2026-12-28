import { accuracy } from '../../../../backend/src/shared/speechScoring';
import { DASHBOARD_TEXT } from '../m09_dashboard/dashboardText';
import { gameLabels } from '../m09_dashboard/insightText';
import { shortDate, shortTime } from '../m09_dashboard/practiceText';
import { dateLabel, duration } from '../m09_dashboard/progressLabels';
import { DOCUMENT } from './documentText';
import { createLayout } from './reportLayout';

const percent = (n) => Number.isFinite(n) ? n + '%' : '—';
const delta = (n) => n > 0 ? '+' + n : String(n);
const ratio = (a, b) => b ? a + ' / ' + b : '—';

function dailyChart(summary, start, end) {
  const date = new Date(start);
  date.setHours(0, 0, 0, 0);
  const daily = new Map(summary.daily.map(({ at, time }) => [at, time]));
  const days = [];
  while (date.getTime() <= end) {
    const at = date.getTime();
    days.push({ at, minutes: (daily.get(at) || 0) / 60000 });
    date.setDate(date.getDate() + 1);
  }
  return days;
}

export function reportPages(report) {
  const { language, start, end, summary, words, goals, badges, baseline, mood } = report;
  const t = DOCUMENT[language];
  const labels = DASHBOARD_TEXT[language];
  const games = gameLabels(language);
  const date = (at) => dateLabel(at, language);
  const sessionDate = (at) => shortDate(at, language) + '  ·  ' + shortTime(at);
  const time = (ms) => duration(ms, language);
  const goalName = (g) => g.title || labels.skills[g.skill] || (g.type === 'daily_minutes' ? t.dailyMinutes : labels.weeklyWords);
  const page = createLayout(report, t, date);
  if (summary) {
    page.heading(report.days === 30 ? t.monthly : t.summary, 116);
    page.tiles([[t.sessions, summary.sessions], [t.time, time(summary.total)],
      [t.score, percent(summary.accuracy)], [t.stars, summary.stars]]);
    page.note(t.highlight(summary.matched, summary.scored, summary.independent));
    page.chart(dailyChart(summary, start, end));
    page.heading(t.perGame + '   ·   ' + t.completed + '  ' + summary.completed, summary.games.length * 34 + 8);
    page.bars(summary.games.map(([id, ms]) => [games[id], ms / (summary.total || 1), time(ms)]));
    page.note(t.timing);
  }
  if (baseline) {
    page.heading(t.baseline, 118);
    page.tiles([[t.first, percent(baseline.first)], [t.last, percent(baseline.latest)],
      [t.change, baseline.change == null ? '—' : delta(baseline.change) + ' ' + t.points]]);
    page.note(baseline.change == null ? t.noComparison :
      date(baseline.firstAt) + '   –   ' + date(baseline.latestAt) + '     ·     ' + t.screening);
    if (baseline.levels.length) {
      page.table(t.level, [[t.game, 32], [t.initial, 24], [t.level, 14], [t.latest, 15], [t.change, 15]],
        baseline.levels.map((row) => [games[row.activity], date(row.at), row.first, row.level, delta(row.change)]), t.compare);
    }
  }
  if (goals) {
    page.table(t.goals, [[t.goal, 38], [t.target, 23], [t.weeks, 17], [t.status, 22]],
      goals.map((g) => [
        goalName(g), g.target ? ratio(g.current, g.target) + '   ' + percent(g.percent) : g.current,
        ratio(g.weeksMet, g.weeks), g.status === 'completed' ? t.finished : t[g.status] || '—',
      ]), goals.length ? t.planned : t.noGoals);
    if (badges.length) page.table(t.earned, [[t.goal, 65], [t.day, 35]], badges.map((g) => [goalName(g), date(g.at)]));
  }
  if (words) {
    if (report.newWords && report.growth?.length) {
      const peak = Math.max(1, ...report.growth.map((b) => b.learned));
      page.heading(t.growth, report.growth.length * 34 + 8);
      page.bars(report.growth.map(({ from, to, learned }) => [
        report.days === 7 ? shortDate(to, language) : shortDate(from, language) + ' – ' + shortDate(to, language),
        learned / peak, learned,
      ]));
    }
    page.table(t.words + '   ·   ' + t.learned + '  ' + report.newWords,
      [[t.en, 17], [t.ur, 16], [t.spoken, 14], [t.correct, 21], [t.clarity, 13], [t.status, 19]],
      words.map((w) => [w.en, w.ur, t[w.language] || t.unknown,
        w.scored ? ratio(w.matched, w.scored) + '   ' + percent(w.percent) : '—', w.clarity ?? '—', t[w.group]]),
      words.length ? t.wordNote : t.noWords);
  }
  if (mood) {
    page.heading(t.mood, mood.shares ? 228 : 118);
    page.tiles([[t.monitored, mood.monitored], [t.breaks, mood.breaks], [t.events, mood.episodes]]);
    if (mood.shares) {
      page.bars(['happy', 'confused', 'frustrated'].map((key, i) =>
        [t[key], mood.shares[key] / 100, percent(mood.shares[key]), ['#167E71', '#D99016', '#B45166'][i]]));
    }
    page.note(mood.shares ? t.moodNote : t.noMood);
    if (mood.monitored) page.table(t.readings,
      [[t.day, 24], [t.game, 28], [t.happy, 14], [t.confused, 16], [t.frustrated, 18]],
      mood.rows.filter((r) => r.shares).map((r) => [sessionDate(r.at), games[r.game], percent(r.shares.happy),
        percent(r.shares.confused), percent(r.shares.frustrated)]));
    if (mood.breaks) page.table(t.breakHistory,
      [[t.day, 23], [t.game, 25], [t.breaks, 12], [t.triggered, 18], [t.events, 22]],
      mood.rows.filter((r) => r.breaks).map((r) => [sessionDate(r.at), games[r.game], r.breaks,
        r.stressBreaks, r.episodes]), t.episodeNote);
  }
  if (summary) page.table(t.daily, [[t.day, 24], [t.sessions, 15], [t.time, 22], [t.score, 23], [t.stars, 16]],
    summary.daily.map((row) => [date(row.at), row.sessions, time(row.time), percent(accuracy(row)), row.stars]));
  if (summary) page.table(t.log, [[t.day, 24], [t.game, 27], [t.time, 19], [t.score, 19], [t.stars, 11]],
    summary.log.map((row) => [sessionDate(row.at), games[row.game],
      time(row.duration), percent(row.score), row.stars]));
  return page.finish();
}
