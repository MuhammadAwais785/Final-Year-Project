import { aggregateStress, buildStressSummary } from './visionMonitor';
import { saveStressSummary } from './stressStore';
import { shouldStartBreak } from '../m07_intervention/shouldStartBreak';
import { EMOTIONS, newCounts } from '../../../../backend/src/shared/moodPolicy';

async function saveVisit({ childId, activity, indicators, sessionClientId, samples }, onSaved) {
  if (!indicators.length) return;
  const summary = await buildStressSummary({ childId, activity, indicators, sessionClientId, samples });
  if (!summary) return;
  await saveStressSummary(childId, summary);
  await onSaved?.();
}

// The overlapping stress window can contain the same frame many times.
// Only the newest labelled capture contributes to this session's totals.
function addSample(current, latest) {
  if (!current.sessionClientId || !latest?.consentVersion || !EMOTIONS.includes(latest.emotion)) return;
  if (current.samples?.version !== latest.consentVersion) {
    current.samples = { version: latest.consentVersion, mood: newCounts(), sum: 0, peak: 0 };
  }
  const samples = current.samples;
  if (samples.last != null && latest.at <= samples.last) return;
  samples.last = latest.at;
  samples.mood[latest.emotion]++;
  samples.sum += latest.stress;
  samples.peak = Math.max(samples.peak, latest.stress);
}

export function createIndicatorVisit(childId, activity, onSaved) {
  let current;
  let closed = false;
  function flush() {
    const previous = current;
    current = null;
    if (previous) saveVisit(previous, onSaved).catch(() => {});
  }

  function receive(indicators, canShare, sessionClientId, onBreak) {
    if (closed) return;
    if (current && current.sessionClientId !== sessionClientId) flush();
    if (!current) current = { childId, activity, sessionClientId, triggered: false };
    current.indicators = canShare === true ? indicators : [];
    if (!canShare) current.samples = null;
    addSample(current, current.indicators[current.indicators.length - 1]);
    if (!onBreak || current.triggered) return;
    const { startBreak, stressedActivity } = shouldStartBreak(indicators, activity);
    if (!startBreak) return;
    const summary = aggregateStress(current.indicators);
    // A finished or paused turn can decline a late camera callback.
    current.triggered = onBreak({
      stressedActivity, startedAt: Date.now(),
      avgStress: summary?.avgStress ?? null, peakStress: summary?.peakStress ?? null,
    }) !== false;
  }

  return { receive, close() { closed = true; flush(); } };
}
