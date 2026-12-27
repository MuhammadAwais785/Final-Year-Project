import { validPlayReward } from '../../../../backend/src/shared/trophyPolicy';
import { ACTIVITIES } from '../../utils/constants';

const DAY_MS = 86400000;

function startOfLocalDay(at) {
  const date = new Date(at);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function sessionDurationMs(session) {
  const start = Number(session.startedAt);
  const end = Number(session.endedAt);
  return session.startedAt != null && Number.isFinite(start) && Number.isFinite(end) && end > start ? end - start : 0;
}

function blank() {
  return { sessions: 0, duration: 0, practiced: 0, correct: 0, stars: 0 };
}

function add(target, session) {
  target.sessions++;
  target.duration += sessionDurationMs(session);
  target.practiced += session.practiced || 0;
  target.correct += session.correct || 0;
  // Only the sticker and completion gold require finishing the round.
  target.stars += session.stars || 0;
}

export function accuracy({ correct, practiced }) {
  return practiced > 0 ? Math.round(100 * correct / practiced) : null;
}

// The API uses a rolling interval. Group the same sessions by their local finish date,
// including the first partial day only when there is a session in that part of the window.
export function practicePeriod(sessions, days, now, playRewards = []) {
  const cutoff = now - days * DAY_MS;
  const totals = blank();
  const byDay = new Map();
  const byGame = new Map(Object.values(ACTIVITIES).map((activity) => [activity, { activity, ...blank() }]));
  const date = new Date(startOfLocalDay(now));
  for (let i = 0; i < days; i++) {
    byDay.set(date.getTime(), blank());
    date.setDate(date.getDate() - 1);
  }

  const included = [];
  for (const session of sessions) {
    const at = session.endedAt || session.startedAt;
    if (!Number.isFinite(at) || at < cutoff || at > now) continue;
    included.push(session);
    const day = startOfLocalDay(at);
    if (!byDay.has(day)) byDay.set(day, blank());
    add(totals, session);
    add(byDay.get(day), session);
    const game = byGame.get(session.activity);
    if (game) add(game, session);
  }

  // Play receipts contribute stars only. They are never speech samples.
  for (const row of playRewards || []) {
    if (!validPlayReward(row) || row.endedAt < cutoff || row.endedAt > now) continue;
    const day = startOfLocalDay(row.endedAt);
    if (!byDay.has(day)) byDay.set(day, blank());
    totals.stars += row.stars;
    byDay.get(day).stars += row.stars;
  }
  const daily = Array.from(byDay, ([day, entry]) => ({ day, ...entry, minutes: entry.duration / 60000 }))
    .sort((a, b) => a.day - b.day);
  return {
    included,
    practice: {
      ...totals,
      minutes: Math.round(totals.duration / 60000),
      daily,
      games: Array.from(byGame.values()),
      activeDays: daily.filter((point) => point.sessions > 0).length,
    },
  };
}
