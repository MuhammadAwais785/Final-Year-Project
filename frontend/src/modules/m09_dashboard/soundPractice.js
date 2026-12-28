import { ACTIVITIES } from '../../utils/constants';
import { soundItem } from '../m03_games/soundContent';
import { attemptScore, isScoredMatch, isScoredStatus } from '../../../../backend/src/shared/speechScoring';

// A prompt contributes once per completed round. Recognition at any point
// resolves that round. A parent override has no machine score, including
// after sync, so it cannot establish or prolong a series of misses.
export const REPEATED_ROUNDS = 3;

export function soundPractice(sessions, attempts, since) {
  const ends = new Map(sessions.filter((s) => s.clientId && !s.partial &&
    s.activity === ACTIVITIES.SOUND_IMITATION && s.endedAt >= since).map((s) => [s.clientId, s.endedAt]));
  const bySound = new Map();
  for (const attempt of attempts) {
    if (!isScoredStatus(attempt?.status)) continue;
    const { sessionClientId, promptId } = attempt;
    if (!ends.has(sessionClientId) || !soundItem(promptId)) continue;
    if (!bySound.has(promptId)) bySound.set(promptId, new Map());
    const rounds = bySound.get(promptId);
    const entry = rounds.get(sessionClientId) || { end: ends.get(sessionClientId) };
    if (attemptScore(attempt) === null) entry.assisted = true;
    else if (isScoredMatch(attempt)) entry.matched = true;
    rounds.set(sessionClientId, entry);
  }

  const stats = [];
  for (const [id, rounds] of bySound) {
    const results = [...rounds.values()].filter((r) => !r.assisted || r.matched).sort((a, b) => b.end - a.end);
    if (!results.length) continue;
    const matched = results.filter((r) => r.matched).length;
    const flagged = results.length >= REPEATED_ROUNDS && results.slice(0, REPEATED_ROUNDS).every((r) => !r.matched);
    stats.push({ id, matched, total: results.length, flagged, last: results[0].end });
  }
  return stats.sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.last - a.last);
}
