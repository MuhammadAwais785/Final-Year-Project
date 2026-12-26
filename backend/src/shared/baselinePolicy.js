// Only rules shared by the phone and API. Task artwork and storage stay on their own side.
const MAX_ATTEMPTS = 3; // BR-5
const REASSESS_DAYS = 30; // BR-6
const DAY_MS = 86400000;
const SPEECH_VERSIONS = Object.freeze({ en: 'speech-v2-en', ur: 'speech-v2-ur' });

function nextScreeningAt(lastCompleted) {
  return new Date(lastCompleted.completedAt).getTime() + REASSESS_DAYS * DAY_MS;
}

function isScored({ result }) {
  return result === 'said' || result === 'incorrect';
}

// Speech v2 excludes skipped and unclear answers. A valid zero is different from no score.
function speechBreakdown(responses) {
  let named = 0;
  let attempted = 0;
  let unclear = 0;
  let skipped = 0;
  for (const answer of responses) {
    if (isScored(answer)) {
      attempted++;
      if (answer.result === 'said') named++;
    } else if (answer.result === 'inconclusive') unclear++;
    else if (answer.result === 'skipped') skipped++;
  }
  const score = attempted ? Math.round(100 * named / attempted) : null;
  return { attempted, named, notYet: attempted - named, score, unclear, skipped };
}

module.exports = { MAX_ATTEMPTS, REASSESS_DAYS, DAY_MS, SPEECH_VERSIONS, nextScreeningAt, isScored, speechBreakdown };
