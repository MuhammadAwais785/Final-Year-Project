// Only a second sustained window, captured during this break, is actionable.
// Older events have no recovery field and must never create an alert.
const RECOVERY = ['unknown', 'lower', 'high', 'persistent'];
const OUTCOMES = ['skipped', 'partial', 'completed'];
const SOUND_IDS = ['rain', 'birds', 'waves'];
const MERGE_MS = 5 * 60 * 1000;
const BREAK = Object.freeze({ WINDOW_MS: 10000, STRESS_THRESHOLD: 0.65, MIN_SAMPLES: 3, MIN_SPAN_RATIO: 0.8 });
const MIN_SPAN_MS = BREAK.WINDOW_MS * BREAK.MIN_SPAN_RATIO;
const isEpisode = (event) => event?.triggerType === 'sustained_stress' && event.recovery === 'persistent' &&
  Number.isFinite(event.startedAt) && Number.isFinite(event.endedAt) && event.endedAt - event.startedAt >= MIN_SPAN_MS;
const episodeTime = (event) => event.endedAt ?? event.startedAt;

// Keep the original rows for history and acknowledge only events actually seen.
function activeEpisodes(events) {
  const groups = [];
  const byChild = new Map();
  const assigned = new Map();
  const pending = events.filter((item) => isEpisode(item) && !item.acknowledgedAt)
    .sort((a, b) => episodeTime(b) - episodeTime(a));
  for (const item of pending) {
    // A server-assigned group is authoritative, including for out-of-order uploads.
    const key = item.alertGroup && item.childId + '/' + item.alertGroup;
    const previous = key ? assigned.get(key) : byChild.get(item.childId);
    if (previous && (key || episodeTime(previous.latest) - episodeTime(item) <= MERGE_MS)) {
      previous.items.push(item);
    } else {
      const group = { latest: item, items: [item] };
      byChild.set(item.childId, group);
      if (key) assigned.set(key, group);
      groups.push(group);
    }
  }
  return groups;
}

module.exports = { BREAK, MIN_SPAN_MS, RECOVERY, OUTCOMES, SOUND_IDS, MERGE_MS, isEpisode, activeEpisodes };
