import { learningHistory } from '../../../../backend/src/shared/learningHistory';

// Retain a compact record of each evicted lesson so first mastery and the
// activity log survive the 200-session limit without retaining raw attempts.
export function retainReportHistory({ childId, previous, dropped, kept, attempts }) {
  if (!dropped.length) return previous;
  const reportArchive = previous.filter((row) => !kept.has(row.clientId));
  return learningHistory({ childId, sessions: dropped, attempts, reportArchive, now: Infinity });
}
