import { isScoredStatus } from '../../../../../backend/src/shared/speechScoring';

const ratio = (count, total) => total ? count / total : null;

function feedbackTimes(rows) {
  const times = rows.map((row) => row.delayMs)
    .filter((ms) => Number.isFinite(ms) && ms >= 0).sort((a, b) => a - b);
  const n = times.length;
  const middle = Math.floor(n / 2);
  return {
    count: n,
    median: n ? (times[middle] + times[Math.floor((n - 1) / 2)]) / 2 : null,
    p95: times[Math.ceil(n * 0.95) - 1] ?? null,
    max: times[n - 1] ?? null,
    ideal: times.filter((ms) => ms < 100).length,
    per1: times.filter((ms) => ms <= 1000).length,
    fr13: times.filter((ms) => ms <= 3000).length,
  };
}

// Independent observer vs automatic full acceptance. No effect on child scores.
// Keep unscored speech in coverage and the all-target hit rate (BR-22).
export function checkMetrics(rows) {
  const spoken = rows.filter((row) => isScoredStatus(row.expected));
  const silence = rows.filter((row) => row.expected === 'silence');
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const row of spoken) {
    if (!isScoredStatus(row.status)) continue;
    const full = row.expected === 'recognized';
    if (row.status === 'recognized') {
      if (full) tp++;
      else fp++;
    } else if (full) fn++;
    else tn++;
  }
  const decided = tp + fp + fn + tn;
  const targets = spoken.filter((row) => row.expected === 'recognized').length;
  return {
    tp, fp, fn, tn, decided, targets, spoken: spoken.length,
    skipped: rows.length - spoken.length - silence.length,
    silence: silence.length,
    silentAccepts: silence.filter((row) => row.status === 'recognized').length,
    unclear: spoken.filter((row) => row.status === 'inconclusive').length,
    missedVoice: spoken.filter((row) => row.status === 'no_response').length,
    targetRate: ratio(tp, targets),
    accuracy: ratio(tp + tn, decided),
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
    f1: ratio(2 * tp, 2 * tp + fp + fn),
    specificity: ratio(tn, tn + fp),
    coverage: ratio(decided, spoken.length),
    timing: feedbackTimes(spoken),
  };
}
