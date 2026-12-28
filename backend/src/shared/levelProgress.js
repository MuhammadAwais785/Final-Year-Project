// FR-9, BR-14, BR-18. Pure replay over one child's metadata, shared by
// React Native and Node. A stored level or a round total is never proof.
const { ACTIVITIES, LEVELS, ROUND_SIZE, BANDS, practiceIds } = require('./practiceCatalog');
const { isSoundFocus } = require('./soundSessions');
const { MIN_INDEPENDENT_SCORE } = require('./speechScoring');
const {
  RECENT_ROUNDS, roundEvidence, validRoundMetrics, countAnswers, summarizeMetrics, recentPractice
} = require('./difficultyPolicy');

const RULES = Object.freeze({
  WORD_WINDOW: 4, MIN_MATCHES: 2, ACCURACY: 0.7, STREAK: 3, LOW_ROUNDS: 2, MIN_SCORED: 3,
  MIN_SCORE: MIN_INDEPENDENT_SCORE
});
const FIRST = LEVELS[0];
const LAST = LEVELS[LEVELS.length - 1];
const CHANGE_LIMIT = 10;
const byTime = (a, b) => a.endedAt - b.endedAt || (a.clientId < b.clientId ? -1 : a.clientId > b.clientId ? 1 : 0);

// Retain only the evidence needed to replay older synced sessions after
// they leave the phone's full-history cache. No speech text or sound.
function compactLevelRounds(sessions, attempts, childId) {
  const grouped = new Map();
  for (const s of sessions) {
    if (typeof s?.clientId !== 'string' || !s.clientId || (childId && childId !== s.childId) ||
        s.partial !== false || s.practiced !== ROUND_SIZE || isSoundFocus(s) ||
        !Number.isFinite(s.endedAt) || !LEVELS.includes(s.level ?? FIRST)) continue;
    grouped.set(s.clientId, { session: s, answers: new Map() });
  }
  if (!grouped.size) return [];
  for (const a of attempts) {
    if (a?.promptId && Number.isFinite(a.at)) {
      grouped.get(a.sessionClientId)?.answers.set(a.promptId + ':' + a.at, a);
    }
  }
  const rounds = [];
  for (const { session, answers } of grouped.values()) {
    const { clientId, activity, level = FIRST, endedAt, contentBand } = session;
    if (!answers.size) continue;
    const ordered = [...answers.values()].sort((a, b) => a.at - b.at);
    const evidence = roundEvidence(ordered);
    if (evidence.answers.length > ROUND_SIZE) continue;
    rounds.push({
      clientId, childId: session.childId, activity, level, endedAt, contentBand,
      manualLevel: session.manualLevel === true, ...evidence
    });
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

function nextLevel(level, highest, lowRounds, ready) {
  if (lowRounds >= RULES.LOW_ROUNDS) {
    return { to: Math.max(FIRST, level - 1), reason: level === FIRST ? 'review' : 'easier' };
  }
  if (!ready) return { to: level, reason: 'practice' };
  if (level === LAST) return { to: level, reason: 'mastered' };
  return { to: level + 1, reason: level === highest ? 'unlocked' : 'return' };
}

function evaluateActivity(activity, rounds, age, evaluations) {
  let level = FIRST;
  let highest = FIRST;
  let streak = 0;
  let lowRounds = 0;
  const records = new Map();
  const changes = [];
  let lastEvaluation = null;
  const recent = [];

  function word(id) {
    if (!records.has(id)) records.set(id, { results: [], last: 0 });
    return records.get(id);
  }

  // Only an eligible round updates the streak and the per-word history.
  function applyRound(round, pool, stats) {
    if (round.manualLevel) return 'manual';
    if (round.level !== level) return 'otherLevel';
    if (stats.scored < RULES.MIN_SCORED) return 'insufficient';
    for (const [id, result] of round.answers) {
      streak = result === 1 ? Math.min(RULES.STREAK, streak + 1) : 0;
      if (result === null) continue;
      const record = word(id);
      record.results.push(result);
      if (record.results.length > RULES.WORD_WINDOW) record.results.shift();
      record.last = round.endedAt;
    }
    lowRounds = stats.correct / stats.scored < RULES.ACCURACY ? lowRounds + 1 : 0;
    const ready = streak >= RULES.STREAK && pool.every((id) => mastered(word(id).results));
    const { to, reason } = nextLevel(level, highest, lowRounds, ready);
    lastEvaluation = { at: round.endedAt, from: level, to, reason };
    const firstMastery = reason === 'mastered' && changes[changes.length - 1]?.reason !== reason;
    if (to !== level || firstMastery) {
      changes.push(lastEvaluation);
      if (changes.length > CHANGE_LIMIT) changes.shift();
      streak = 0;
      lowRounds = 0;
    }
    level = to;
    highest = Math.max(highest, level);
    return reason;
  }

  for (const round of rounds) {
    // A stale device, locked route or a voluntary easier exercise cannot
    // jump levels, undo progress or break a streak in the active lesson.
    if (round.activity !== activity) continue;
    const band = BANDS.includes(round.contentBand) ? round.contentBand : age;
    const pool = practiceIds(activity, round.level, band);
    const answers = round.answers;
    if (!pool.length || answers.some(([id]) => !pool.includes(id))) continue;
    const counts = countAnswers(answers);
    if (round.level === level || (round.manualLevel && round.level <= highest)) {
      recent.push({ round, counts });
      if (recent.length > RECENT_ROUNDS) recent.shift();
    }
    const from = level;
    const reason = applyRound(round, pool, counts);
    evaluations?.push({
      clientId: round.clientId, activity, at: round.endedAt, from, to: level, played: round.level, reason,
      ...summarizeMetrics({ ...round.metrics, ...counts })
    });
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
    pending, priority, streak, lastEvaluation, changes,
    ...recentPractice(recent)
  };
}

function orderedRounds({ childId, sessions = [], attempts = [], levelArchive = [] }) {
  const byId = new Map();
  for (const old of levelArchive) {
    if (!validArchiveRound(old, childId)) continue;
    byId.set(old.clientId, validRoundMetrics(old.metrics, old.answers) ? old : { ...old, metrics: null });
  }
  for (const current of compactLevelRounds(sessions, attempts, childId)) byId.set(current.clientId, current);
  return [...byId.values()].sort(byTime);
}

// The journal is reproduced from the same immutable session IDs on phone and
// server. Avoid allocating the full log for each ordinary dashboard refresh.
function replay(history, evaluations) {
  const rounds = orderedRounds(history);
  return Object.values(ACTIVITIES).map((activity) => evaluateActivity(activity, rounds, history.age, evaluations));
}

function summarizeActivityLevels(history = {}) {
  return replay(history);
}

function difficultyReport(history) {
  const evaluations = [];
  const levels = replay(history, evaluations);
  evaluations.sort((a, b) => b.at - a.at || b.clientId.localeCompare(a.clientId));
  return { levels, evaluations };
}

module.exports = { RULES, compactLevelRounds, summarizeActivityLevels, difficultyReport };
