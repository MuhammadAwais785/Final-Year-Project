import { DAY_MS } from '../../../../backend/src/shared/goalPolicy';
import { sessionDurationMs } from '../../../../backend/src/shared/practiceHistory';
import { completionSticker } from '../../../../backend/src/shared/trophyPolicy';

function lesson(row) {
  return {
    key: (row.mode ? 'play-' : 'speech-') + row.clientId,
    game: row.mode || row.activity, at: row.endedAt, stars: row.stars,
    complete: !!completionSticker(row), turns: row.turns ?? row.practiced,
    duration: row.mode ? row.durationMs : sessionDurationMs(row),
    counts: row.counts, outcomes: row.outcomes, language: row.practiceLanguage,
  };
}

function addTime(map, key, duration) {
  if (!map.has(key)) map.set(key, null);
  if (Number.isFinite(duration)) map.set(key, (map.get(key) || 0) + duration);
}

export function activityStats({ history, receipts, now }, days, game) {
  const rows = [...history, ...receipts].map(lesson)
    .filter((row) => row.at <= now && (game === 'all' || row.game === game))
    .sort((a, b) => b.at - a.at);
  const comparisons = [7, 30].map((span) => {
    const period = span * DAY_MS;
    const time = (end) => {
      let sum = null;
      let played = false;
      for (const row of rows) {
        if (row.at <= end - period) break;
        if (row.at > end) continue;
        played = true;
        if (Number.isFinite(row.duration)) sum = (sum ?? 0) + row.duration;
      }
      return played ? sum : 0;
    };
    return { span, current: time(now), before: time(now - period) };
  });
  const byDay = new Map();
  const byGame = new Map();
  const completed = [];
  const selected = [];
  let total = null;
  for (const row of rows) {
    if (days && row.at < now - days * DAY_MS) break;
    selected.push(row);
    if (row.complete) completed.push(row);
    if (Number.isFinite(row.duration)) total = (total ?? 0) + row.duration;
    addTime(byDay, new Date(row.at).setHours(0, 0, 0, 0), row.duration);
    addTime(byGame, row.game, row.duration);
  }
  return { comparisons, completed, rows: selected, total, daily: [...byDay], games: [...byGame] };
}
