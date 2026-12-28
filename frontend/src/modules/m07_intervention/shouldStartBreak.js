import { BREAK, MIN_SPAN_MS } from '../../../../backend/src/shared/interventionPolicy';

// M05 rejects low confidence, missing faces and gaps before reporting a
// continuous window. M07 only decides if the high scores are sustained.
export function shouldStartBreak(indicators = [], activity = null) {
  const idle = { startBreak: false, stressedActivity: null };
  if (!Array.isArray(indicators) || indicators.length < BREAK.MIN_SAMPLES ||
      indicators.some((sample) => !Number.isFinite(sample?.at))) return idle;

  const sorted = [...indicators].sort((a, b) => a.at - b.at);
  const latest = sorted[sorted.length - 1].at;
  const recent = sorted.filter(({ at }) => at >= latest - BREAK.WINDOW_MS);
  if (recent.length < BREAK.MIN_SAMPLES ||
      latest - recent[0].at < MIN_SPAN_MS) return idle;

  // Duplicate timestamps cannot count as independent evidence.
  const sustained = recent.every(({ at, stress }, index) =>
    (index === 0 || at > recent[index - 1].at) &&
    Number.isFinite(stress) && stress >= BREAK.STRESS_THRESHOLD && stress <= 1);
  return sustained ? { startBreak: true, stressedActivity: activity } : idle;
}
