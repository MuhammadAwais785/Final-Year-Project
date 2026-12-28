import { validPlayReward } from '../../../../backend/src/shared/trophyPolicy';
import { addSpeechScores, emptySpeechScores, indexSpeechScores } from '../../../../backend/src/shared/speechScoring';
import { childRounds, clarityAttempts } from '../../../../backend/src/shared/practiceHistory';
import { ACTIVITIES } from '../../utils/constants';
export { accuracy } from '../../../../backend/src/shared/speechScoring';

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
  return { sessions: 0, duration: 0, practiced: 0, correct: 0, ...emptySpeechScores(), stars: 0 };
}

function add(target, session, scores) {
  target.sessions++;
  target.duration += sessionDurationMs(session);
  target.practiced += session.practiced || 0;
  target.correct += session.correct || 0;
  addSpeechScores(target, scores);
  // Only the sticker and completion gold require finishing the round.
  target.stars += session.stars || 0;
}

// The API uses a rolling interval. Group the same sessions by their local finish date,
// including the first partial day only when there is a session in that part of the window.
export function practicePeriod(sessions, days, now, playRewards = [], history = {}) {
  const { attempts = [], reportArchive = [], childId } = history;
  const cutoff = now - days * DAY_MS;
  const totals = blank();
  const byDay = new Map();
  const byGame = new Map(Object.values(ACTIVITIES).map((activity) => [activity, { activity, ...blank() }]));
  const date = new Date(startOfLocalDay(now));
  for (let i = 0; i < days; i++) {
    byDay.set(date.getTime(), blank());
    date.setDate(date.getDate() - 1);
  }

  const withinPeriod = (session) => {
    const at = session.endedAt || session.startedAt;
    return Number.isFinite(at) && at >= cutoff && at <= now;
  };
  const included = childRounds(sessions, childId).filter(withinPeriod);
  const scoreIndex = indexSpeechScores(included, attempts);
  const seen = new Set(included.map((s) => s.clientId));
  for (const row of childRounds(reportArchive, childId)) {
    if (!row.clientId || !withinPeriod(row)) continue;
    if (!seen.has(row.clientId)) included.push(row);
    // A cloud summary can overlap a local archive without supplying attempts.
    if (!scoreIndex.has(row.clientId) && row.counts) scoreIndex.set(row.clientId, row.counts);
  }
  for (const session of included) {
    const at = session.endedAt || session.startedAt;
    const scores = scoreIndex.get(session.clientId);
    const day = startOfLocalDay(at);
    if (!byDay.has(day)) byDay.set(day, blank());
    add(totals, session, scores);
    add(byDay.get(day), session, scores);
    const game = byGame.get(session.activity);
    if (game) add(game, session, scores);
  }

  // Play receipts contribute stars only. They are never speech samples.
  for (const row of childRounds((playRewards || []).filter(validPlayReward), childId)) {
    if (row.endedAt < cutoff || row.endedAt > now) continue;
    const day = startOfLocalDay(row.endedAt);
    if (!byDay.has(day)) byDay.set(day, blank());
    totals.stars += row.stars;
    byDay.get(day).stars += row.stars;
  }
  const daily = Array.from(byDay, ([day, entry]) => ({ day, ...entry, minutes: entry.duration / 60000 }))
    .sort((a, b) => a.day - b.day);
  return {
    included,
    clarity: clarityAttempts(included, attempts),
    practice: {
      ...totals,
      minutes: Math.round(totals.duration / 60000),
      daily,
      games: Array.from(byGame.values()),
      activeDays: daily.filter((point) => point.sessions > 0).length,
    },
  };
}
