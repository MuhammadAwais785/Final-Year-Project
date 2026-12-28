import { learningHistory } from '../../../../backend/src/shared/learningHistory';
import { PROGRESS_HISTORY_VERSION } from '../../../../backend/src/shared/speechScoring';

// Report changes must not invalidate the historical rules used to evaluate goals.
export const REPORT_ARCHIVE_VERSION = 1;
export const hasReportHistory = (meta) => !!meta?.hasLessonArchive &&
  meta.reportArchiveVersion === REPORT_ARCHIVE_VERSION && meta.progressHistoryVersion === PROGRESS_HISTORY_VERSION;

// Retain a compact record of each evicted lesson so first mastery and the
// activity log survive the 200-session limit without retaining raw attempts.
export function retainReportHistory({ childId, previous, dropped, kept, attempts }) {
  if (!dropped.length) return previous;
  const reportArchive = previous.filter((row) => !kept.has(row.clientId));
  return learningHistory({ childId, sessions: dropped, attempts, reportArchive, now: Infinity });
}
