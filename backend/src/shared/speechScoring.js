// BR-22. The game can give practice credit without measuring a spoken answer.
// This module only sees the metadata that both the phone and server retain.
const MAX_PROMPT_ATTEMPTS = 5;
const MIN_INDEPENDENT_SCORE = 60;
// Older goal summaries stored an accepted parent answer as an independent match.
// Only summaries rebuilt from the attempt records can make that distinction.
const PROGRESS_HISTORY_VERSION = 2;

const SCORED_STATUSES = Object.freeze(['incorrect', 'partial', 'recognized']);
const SPEECH_STATUSES = Object.freeze([...SCORED_STATUSES, 'inconclusive', 'no_response']);

function isScoredStatus(status) {
  return SCORED_STATUSES.includes(status);
}

function needsRetry(status) {
  return status === 'incorrect' || status === 'partial' || status === 'no_response';
}

function attemptScore({ status, score, judgedBy }) {
  if (judgedBy === 'parent' || !isScoredStatus(status)) return null;
  if (status === 'partial' && (score === 0 || score === 100)) return null;
  return Number.isFinite(score) && score >= 0 && score <= 100 ? score : null;
}

function isScoredMatch(answer) {
  const score = attemptScore(answer);
  return answer.status === 'recognized' && score !== null && score > 0;
}

// A null result carries no evidence of success or failure. In particular,
// a parent acceptance still has a null score after local-only fields are removed.
function independentEvidence(answer) {
  const score = attemptScore(answer);
  if (score === null || answer.hintLevel !== 0) return null;
  if (answer.status === 'incorrect') return 0;
  // A close pronunciation is useful practice, but cannot raise or lower a level.
  if (answer.status === 'partial') return null;
  return score >= MIN_INDEPENDENT_SCORE ? 1 : null;
}

// Unclear audio alone carries no penalty. A hint, a missed answer or
// an unverified acceptance rules out unaided credit for this question.
function neededSupport(answer) {
  if (answer.hintLevel > 0) return true;
  if (answer.status === 'recognized') return independentEvidence(answer) !== 1;
  return needsRetry(answer.status);
}

function emptySpeechScores() {
  return { scored: 0, matched: 0, independent: 0, partialMatches: 0 };
}

// One question can take several tries. A later match replaces earlier misses.
// A parent decision ends the question but provides no machine judgement.
function countPrompts(session, rows, onPrompt) {
  const counts = emptySpeechScores();
  let completed = 0;
  let tries = 0;
  let missed = false;
  let close = false;
  let supported = false;
  let clarityTotal = 0;
  let clarityCount = 0;
  rows.sort((a, b) => a.at - b.at);
  for (let i = 0; i < rows.length && completed < session.practiced; i++) {
    const answer = rows[i];
    const accepted = answer.status === 'recognized';
    const score = attemptScore(answer);
    if (score !== null) {
      clarityTotal += score;
      clarityCount++;
      if (answer.status === 'partial') close = true;
      if (answer.status === 'incorrect') missed = true;
    }
    if (neededSupport(answer)) supported = true;
    tries++;
    const next = rows[i + 1];
    // A new picture identifies the end even if an old sync page lacks some retries.
    // The last open question of a partial round has no outcome yet.
    const movedOn = next ? next.promptId !== answer.promptId : !session.partial;
    if (!accepted && tries < MAX_PROMPT_ATTEMPTS && !movedOn) continue;

    const matched = isScoredMatch(answer);
    if (matched) counts.matched++;
    if (matched && !supported) counts.independent++;
    // The best supported effort counts once. A later full match supersedes
    // a partial, and a parent decision still leaves the question unscored.
    if (!accepted && close) counts.partialMatches++;
    const scored = matched || (!accepted && (missed || close));
    if (scored) counts.scored++;
    if (onPrompt) {
      // BR-37. Only the first hint counts as minimal help. Keep this separate
      // from the stricter evidence used to unlock a new level.
      const mastered = matched && answer.score >= MIN_INDEPENDENT_SCORE &&
        (answer.hintLevel === 0 || answer.hintLevel === 1);
      onPrompt(session, answer.promptId, { scored, matched, mastered, supported, clarityTotal, clarityCount });
    }
    completed++;
    clarityTotal = 0;
    clarityCount = 0;
    tries = 0;
    missed = false;
    close = false;
    supported = false;
  }
  return counts;
}

// Keep old practice totals intact. A session total alone cannot tell us
// which questions were unclear, silent or accepted by a parent.
function indexSpeechScores(sessions, attempts = [], onPrompt) {
  const groups = new Map();
  for (const s of sessions) {
    if (s.clientId && s.practiced > 0) groups.set(s.clientId, { session: s, rows: new Map() });
  }
  for (const a of attempts) {
    const group = groups.get(a?.sessionClientId);
    if (!group || !a.promptId || !Number.isFinite(a.at)) continue;
    // Same identity as the sync API. A replayed page must not add another try.
    const key = `${a.promptId}:${a.at}`;
    if (!group.rows.has(key)) group.rows.set(key, a);
  }
  const scores = new Map();
  for (const [id, { session, rows }] of groups) {
    // Only a missing record may use an archived summary. A recorded
    // question with zero scored answers must keep that result.
    if (rows.size) scores.set(id, countPrompts(session, [...rows.values()], onPrompt));
  }
  return scores;
}

function addSpeechScores(total, counts) {
  total.matched += counts?.matched ?? 0;
  total.scored += counts?.scored ?? 0;
  total.independent += counts?.independent ?? 0;
  total.partialMatches += counts?.partialMatches ?? 0;
}

function accuracy({ matched, scored }) {
  return scored > 0 ? Math.round(100 * matched / scored) : null;
}

function formatAccuracy(counts, empty = '—') {
  const percent = accuracy(counts);
  return percent === null ? empty : `${counts.matched}/${counts.scored} (${percent}%)`;
}

module.exports = {
  SCORED_STATUSES, SPEECH_STATUSES,
  MAX_PROMPT_ATTEMPTS, MIN_INDEPENDENT_SCORE, PROGRESS_HISTORY_VERSION,
  isScoredStatus, needsRetry, attemptScore, isScoredMatch, independentEvidence, neededSupport, emptySpeechScores,
  indexSpeechScores, addSpeechScores, accuracy, formatAccuracy
};
