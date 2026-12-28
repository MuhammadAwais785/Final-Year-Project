const { isEpisode } = require('./interventionPolicy');
const { childRounds, sessionDurationMs } = require('./practiceHistory');

const EMOTIONS = ['happy', 'confused', 'frustrated'];
const newCounts = () => ({ happy: 0, confused: 0, frustrated: 0 });
const total = (counts) => EMOTIONS.reduce((n, name) => n + counts[name], 0);

function validMood(mood) {
  return mood && Object.keys(mood).length === 3 &&
    EMOTIONS.every((key) => Number.isInteger(mood[key]) && mood[key] >= 0 && mood[key] <= 1000000) &&
    total(mood) > 0;
}

function canUseMood(consent) {
  return consent?.audioLocalAllowed === true && consent.cameraAllowed === true &&
    consent.derivedSyncAllowed === true;
}

// Only model-labelled samples enter the denominator. Round to whole percentages
// while assigning leftover points to the largest fractions.
function percentages(counts) {
  const size = total(counts);
  if (!size) return null;
  const shares = EMOTIONS.map((name) => 100 * counts[name] / size);
  const result = shares.map(Math.floor);
  const order = [0, 1, 2].sort((a, b) => (shares[b] - result[b]) - (shares[a] - result[a]));
  const left = 100 - result.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < left; i++) result[order[i]]++;
  return Object.fromEntries(EMOTIONS.map((key, i) => [key, result[i]]));
}

function moodTimeline({ childId, history, playRewards = [], summaries = [], breaks = [], start, end }) {
  const sessions = new Map();
  const totals = newCounts();
  for (const row of [...history, ...(playRewards || [])]) {
    if (!row.clientId || row.childId !== childId || !Number.isFinite(row.endedAt) ||
        row.endedAt < start || row.endedAt > end) continue;
    sessions.set(row.clientId, {
      id: row.clientId, at: row.endedAt, game: row.mode || row.activity,
      duration: row.mode ? row.durationMs : sessionDurationMs(row), counts: newCounts(),
      breaks: 0, stressBreaks: 0, episodes: 0,
    });
  }
  for (const sample of childRounds(summaries, childId)) {
    const row = sessions.get(sample.sessionClientId);
    if (!row || !sample.clientId || !validMood(sample.mood) || total(sample.mood) !== sample.sampleCount) continue;
    for (const key of EMOTIONS) {
      row.counts[key] += sample.mood[key];
      totals[key] += sample.mood[key];
    }
  }
  for (const event of childRounds(breaks, childId)) {
    const row = sessions.get(event.sessionClientId);
    if (!row) continue;
    row.breaks++;
    if (event.triggerType === 'sustained_stress') row.stressBreaks++;
    if (isEpisode(event)) row.episodes++;
  }
  const rows = [...sessions.values()].map((row) => ({ ...row, shares: percentages(row.counts),
    elevated: row.stressBreaks > 0, alert: row.episodes > 0 }))
    .sort((a, b) => b.at - a.at);
  return { rows, shares: percentages(totals), monitored: rows.filter((row) => row.shares).length,
    breaks: rows.reduce((sum, row) => sum + row.breaks, 0) };
}

module.exports = { EMOTIONS, newCounts, validMood, canUseMood, moodTimeline, total };
