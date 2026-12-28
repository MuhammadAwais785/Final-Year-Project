const { attemptScore, independentEvidence, needsRetry } = require('./speechScoring');

// Timing is speech onset in the microphone window. No decoding or network time.
// These are coaching defaults, independent of the score needed to unlock a level.
const RECENT_ROUNDS = 5;
const MAX_RESPONSE_MS = 10000;
const MIN_TIMED = 3;
const PACES = Object.freeze({
  normal: { rate: 1, listenMs: 6000 },
  gentle: { rate: 0.9, listenMs: 8000 },
  slow: { rate: 0.8, listenMs: MAX_RESPONSE_MS }
});

function validResponseMs(value) {
  return Number.isInteger(value) && value >= 0 && value <= MAX_RESPONSE_MS;
}

// The same allowlist applies to the game, local save, sync and restore.
function scoredResponse(answer) {
  const score = attemptScore(answer);
  return score !== null && validResponseMs(answer.responseMs)
    ? { score, responseMs: answer.responseMs } : { score };
}

function paceFor(mean, count) {
  if (count < MIN_TIMED || !validResponseMs(mean)) return 'normal';
  return mean > 6000 ? 'slow' : mean > 3000 ? 'gentle' : 'normal';
}

// Mastery, review and pacing all use the same first clear answer per target.
// Silence occupies that turn even if a retry succeeds. Unclear audio is neutral.
function roundEvidence(attempts) {
  const hints = new Set();
  const first = new Map();
  const review = [];
  let tries = 0;
  let timed = 0;
  let totalMs = 0;
  for (const attempt of attempts) {
    if (attempt.hintLevel > 0) hints.add(attempt.promptId);
    if (attempt.status === 'inconclusive') continue;
    tries++;
    if (first.has(attempt.promptId)) continue;
    first.set(attempt.promptId, independentEvidence(attempt));
    if (needsRetry(attempt.status)) review.push(attempt.promptId);
    const { responseMs } = scoredResponse(attempt);
    if (responseMs !== undefined && attempt.hintLevel === 0) {
      timed++;
      totalMs += responseMs;
    }
  }
  return { answers: [...first], metrics: { tries, hints: hints.size, timed, totalMs, review } };
}

// Old archives contain answers only. Ignore a damaged optional summary without
// discarding those answers or turning a missing response time into zero.
function validRoundMetrics(metrics, answers) {
  if (!metrics) return false;
  const { tries, hints, timed, totalMs, review } = metrics;
  return [tries, hints, timed, totalMs].every((n) => Number.isSafeInteger(n) && n >= 0) &&
    timed <= answers.length && timed <= tries && totalMs <= timed * MAX_RESPONSE_MS &&
    Array.isArray(review) && review.length <= answers.length &&
    review.every((id) => answers.some(([target]) => target === id));
}

function updateTarget(targets, id, answer, round) {
  const target = targets.get(id) ?? { id, correct: 0, scored: 0, misses: 0, lastMiss: 0 };
  if (answer !== null) {
    target.scored++;
    target.correct += answer;
  }
  if (answer === 1) {
    target.misses = 0;
  } else if (answer === 0 || round.metrics?.review.includes(id)) {
    target.misses++;
    target.lastMiss = round.endedAt;
  }
  targets.set(id, target);
}

// Count first answers once. Journal rows and the rolling average share the
// same denominator, including the rule for missing or unsupported answers.
function countAnswers(answers) {
  let scored = 0;
  let correct = 0;
  for (const [, answer] of answers) {
    if (answer === null) continue;
    scored++;
    correct += answer;
  }
  return { scored, correct };
}

function summarizeMetrics({ scored, correct, tries = 0, hints = 0, timed = 0, totalMs = 0 }) {
  const responseMs = timed ? Math.round(totalMs / timed) : null;
  return { accuracy: scored ? Math.round(100 * correct / scored) : null, scored, correct,
    tries, hints, timed, responseMs, pace: timed < MIN_TIMED ? null : paceFor(responseMs, timed) };
}

function recentPractice(rounds) {
  const targets = new Map();
  const totals = { scored: 0, correct: 0, tries: 0, hints: 0, timed: 0, totalMs: 0 };
  for (const { round, counts } of rounds) {
    totals.scored += counts.scored;
    totals.correct += counts.correct;
    if (round.metrics) {
      totals.tries += round.metrics.tries;
      totals.hints += round.metrics.hints;
      totals.timed += round.metrics.timed;
      totals.totalMs += round.metrics.totalMs;
    }
    for (const [id, answer] of round.answers) updateTarget(targets, id, answer, round);
  }
  return { recent: summarizeMetrics(totals), targets: [...targets.values()] };
}

module.exports = {
  RECENT_ROUNDS, PACES, scoredResponse, paceFor,
  roundEvidence, validRoundMetrics, countAnswers, summarizeMetrics, recentPractice
};
