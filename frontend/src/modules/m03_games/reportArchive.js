import { DAY_MS } from '../../../../backend/src/shared/goalPolicy';
import { indexSpeechScores } from '../../../../backend/src/shared/speechScoring';

// The longest mobile reporting window is 30 days. When full attempts are
// evicted, retain only the numbers needed for the period and daily charts.
const WINDOW_MS = 30 * DAY_MS;

export function retainReportHistory({ childId, previous, dropped, kept, attempts, now = Date.now() }) {
  const recent = (s) => s?.childId === childId && s.clientId && !kept.has(s.clientId) &&
    Number.isFinite(s.endedAt) && s.endedAt >= now - WINDOW_MS;
  const rows = new Map(previous.filter(recent).map((s) => [s.clientId, s]));
  const evicted = dropped.filter(recent);
  if (evicted.length) {
    const scores = indexSpeechScores(evicted, attempts);
    for (const session of evicted) {
      const { clientId, activity, startedAt, endedAt, practiced, correct, stars } = session;
      const counts = scores.get(clientId);
      // A totals-only replay must not discard evidence already on this phone.
      if (rows.has(clientId) && !counts) continue;
      rows.set(clientId, { clientId, childId, activity, startedAt, endedAt, practiced, correct, stars, counts });
    }
  }
  return Array.from(rows.values());
}
