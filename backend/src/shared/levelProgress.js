// FR-9, BR-14, BR-18. Pure replay over one child's metadata, shared by
// React Native and Node. A stored level or a round total is never proof.
const { ACTIVITIES, LEVELS, ROUND_SIZE, BANDS, practiceIds } = require('./practiceCatalog');
const { isSoundFocus } = require('./soundSessions');

const RULES = Object.freeze({
  WORD_WINDOW: 4, MIN_MATCHES: 2, ACCURACY: 0.7, STREAK: 3, LOW_ROUNDS: 2, MIN_SCORED: 3,
  MIN_SCORE: 60
});
const FIRST = LEVELS[0];
const LAST = LEVELS[LEVELS.length - 1];
const byTime = (a, b) => a.endedAt - b.endedAt || (a.clientId < b.clientId ? -1 : a.clientId > b.clientId ? 1 : 0);

// First scored answer per target per round. A later retry still earns its
// regular game reward. Silence and unscored help cannot supply a match.
// The classic energy-only fallback scores 45 or 55 without identifying a word.
function evidence(attempt) {
  if (!Number.isFinite(attempt.score) || attempt.score < 0 || attempt.score > 100 ||
      attempt.judgedBy === 'parent' || attempt.hintLevel !== 0) return null;
  if (attempt.status === 'incorrect') return 0;
  if (attempt.status !== 'recognized' || attempt.score < RULES.MIN_SCORE) return null;
  return 1;
}

// Retain only the evidence needed to replay older synced sessions after
// they leave the phone's full-history cache. No speech text or sound.
function compactLevelRounds(sessions, attempts, childId) {
  const grouped = new Map();
  for (const s of sessions) {
    if (typeof s?.clientId !== 'string' || !s.clientId || (childId && childId !== s.childId) ||
        s.partial !== false || s.practiced !== ROUND_SIZE || isSoundFocus(s) ||
        !Number.isFinite(s.endedAt) || !LEVELS.includes(s.level ?? FIRST)) continue;
    grouped.set(s.clientId, { session: s, answers: [] });
  }
  if (!grouped.size) return [];
  for (const a of attempts) {
    if (a?.promptId && Number.isFinite(a.at)) grouped.get(a.sessionClientId)?.answers.push(a);
  }
  const rounds = [];
  for (const { session, answers } of grouped.values()) {
    const { clientId, activity, level = FIRST, endedAt, contentBand } = session;
    const first = new Map();
    for (const a of answers.sort((a, b) => a.at - b.at)) {
      // A hard-to-hear recording is neutral. A silent turn cannot start a
      // winning streak, even if the child later repeats the model.
      if (a.status === 'inconclusive' || first.has(a.promptId)) continue;
      first.set(a.promptId, evidence(a));
    }
    if (first.size > ROUND_SIZE || first.size < RULES.MIN_SCORED) continue;
    rounds.push({ clientId, childId: session.childId, activity, level, endedAt, contentBand, answers: [...first] });
  }
  return rounds;
}

function validArchiveRound(round, childId) {
  if (typeof round?.clientId !== 'string' || !round.clientId || isSoundFocus(round) ||
      (childId && round.childId !== childId) || !Number.isFinite(round.endedAt) ||
      !Array.isArray(round.answers) || round.answers.length > ROUND_SIZE) return false;
  const ids = new Set();
  for (const pair of round.answers) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' ||
        ids.has(pair[0]) || ![0, 1, null].includes(pair[1])) return false;
    ids.add(pair[0]);
  }
  return true;
}

function mastered(results) {
  const correct = results.reduce((sum, answer) => sum + answer, 0);
  return correct >= RULES.MIN_MATCHES && correct / results.length >= RULES.ACCURACY;
}

function evaluateActivity(activity, rounds, age) {
  let level = FIRST;
  let highest = FIRST;
  let streak = 0;
  let lowRounds = 0;
  const records = new Map();
  const changes = [];
  let lastEvaluation = null;

  function word(id) {
    if (!records.has(id)) records.set(id, { results: [], last: 0 });
    return records.get(id);
  }

  for (const round of rounds) {
    // A stale device, locked route or a voluntary easier exercise cannot
    // jump levels, undo progress or break a streak in the active lesson.
    if (round.activity !== activity || round.level !== level) continue;
    const band = BANDS.includes(round.contentBand) ? round.contentBand : age;
    const pool = practiceIds(activity, level, band);
    const answers = round.answers;
    if (answers.some(([id]) => !pool.includes(id))) continue;
    const scored = answers.filter(([, result]) => result === 0 || result === 1);
    if (scored.length < RULES.MIN_SCORED) continue;
    const correct = scored.filter(([, result]) => result === 1).length;
    for (const [id, result] of answers) {
      streak = result === 1 ? Math.min(RULES.STREAK, streak + 1) : 0;
      if (result !== 0 && result !== 1) continue;
      const record = word(id);
      record.results.push(result);
      if (record.results.length > RULES.WORD_WINDOW) record.results.shift();
      record.last = round.endedAt;
    }

    lowRounds = correct / scored.length < RULES.ACCURACY ? lowRounds + 1 : 0;
    const from = level;
    let reason = 'practice';
    if (lowRounds >= RULES.LOW_ROUNDS) {
      level = Math.max(FIRST, level - 1);
      reason = from === FIRST ? 'review' : 'easier';
    } else if (streak >= RULES.STREAK && pool.every((id) => mastered(word(id).results))) {
      level = Math.min(LAST, level + 1);
      reason = from === LAST ? 'mastered' : level > highest ? 'unlocked' : 'return';
      highest = Math.max(highest, level);
    }
    lastEvaluation = { at: round.endedAt, from, to: level, reason };
    if (level !== from || (reason === 'mastered' && changes[changes.length - 1]?.reason !== reason)) {
      changes.push(lastEvaluation);
      streak = 0;
      lowRounds = 0;
    }
  }

  const targets = practiceIds(activity, level, age);
  const pending = targets.filter((id) => !mastered(word(id).results));
  // Equal priorities keep their shuffled order in the game. Previously
  // mastered colours carry forward because later pools include them again.
  const priority = {};
  for (const id of pending) priority[id] = word(id).last;
  return {
    activity, level, unlocked: LEVELS.filter((n) => n <= highest),
    mastered: targets.length - pending.length, total: targets.length,
    pending, priority, streak, lastEvaluation, changes: changes.slice(-10)
  };
}

function summarizeActivityLevels({ childId, age, sessions = [], attempts = [], levelArchive = [] } = {}) {
  const byId = new Map();
  for (const old of levelArchive) {
    if (validArchiveRound(old, childId)) byId.set(old.clientId, old);
  }
  for (const current of compactLevelRounds(sessions, attempts, childId)) byId.set(current.clientId, current);
  const rounds = [...byId.values()].sort(byTime);
  return Object.values(ACTIVITIES).map((activity) => evaluateActivity(activity, rounds, age));
}

module.exports = { RULES, evidence, compactLevelRounds, summarizeActivityLevels };
