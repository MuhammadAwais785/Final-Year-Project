const { childRounds } = require('./practiceHistory');
const { indexSpeechScores } = require('./speechScoring');
const { ACTIVITIES, soundIds } = require('./practiceCatalog');
const { colourIds } = require('./colourCatalog');
const { namingBySkill } = require('./namingCatalog');
const { activityOf, DAY_MS } = require('./goalPolicy');
const { wordId } = require('./goalProgress');

const topics = new Map();
for (const [skill, ids] of Object.entries({ ...namingBySkill, colours: colourIds, sounds: soundIds })) {
  for (const id of ids) topics.set(activityOf(skill) + '/' + id, skill);
}

// Store compact, allowlisted outcomes, never attempts, transcripts or recordings.
// The live session wins over an overlapping page. A page without answers can
// still reuse the previously verified scores for that exact session.
function learningHistory({ childId, sessions = [], attempts = [], reportArchive = [], now = Date.now() }) {
  const records = new Map();
  for (const row of childRounds(reportArchive, childId)) {
    if (row.clientId && Number.isFinite(row.endedAt) && row.endedAt <= now) records.set(row.clientId, row);
  }
  const current = childRounds(sessions, childId).filter((row) =>
    row.clientId && Number.isFinite(row.endedAt) && row.endedAt <= now);
  const prompts = new Map();
  const scores = indexSpeechScores(current, attempts, (session, id, answer) => {
    if (!topics.has(session.activity + '/' + id)) return;
    if (!prompts.has(session.clientId)) prompts.set(session.clientId, new Map());
    const group = prompts.get(session.clientId);
    const outcome = group.get(id) || { id, matched: 0, scored: 0, mastered: false, supported: false,
      clarityTotal: 0, clarityCount: 0 };
    outcome.clarityTotal += answer.clarityTotal;
    outcome.clarityCount += answer.clarityCount;
    if (answer.scored) outcome.scored++;
    if (answer.matched) outcome.matched++;
    if (answer.mastered) outcome.mastered = true;
    if (answer.supported) outcome.supported = true;
    group.set(id, outcome);
  });
  for (const s of current) {
    const { clientId, childId: owner, activity, startedAt, endedAt, practiced, correct, stars,
      level, pausedMs, partial, practiceLanguage } = s;
    const old = records.get(clientId);
    const fallback = old?.activity === activity && old?.endedAt === endedAt && s.synced !== false ? old : null;
    const group = prompts.get(clientId);
    records.set(clientId, {
      clientId, childId: owner, activity, startedAt, endedAt, practiced, correct, stars, level, pausedMs, partial,
      practiceLanguage: practiceLanguage ?? fallback?.practiceLanguage,
      counts: scores.get(clientId) ?? fallback?.counts,
      outcomes: group ? [...group.values()] : fallback?.outcomes || [],
    });
  }
  return [...records.values()].sort((a, b) => a.endedAt - b.endedAt || a.clientId.localeCompare(b.clientId));
}

// First mastery is assigned before any date or category filter. A word copied
// in Sound imitation and the same named picture share one vocabulary entry.
function vocabularyEvents(history) {
  const seen = new Set();
  const events = [];
  for (const row of history) {
    if (row.partial || row.practiced === 0) continue;
    for (const outcome of row.outcomes || []) {
      const skill = topics.get(row.activity + '/' + outcome.id);
      if (!skill) continue;
      const word = wordId(outcome.id, skill);
      const first = !!word && outcome.mastered && !seen.has(word);
      if (first) seen.add(word);
      events.push({ ...outcome, at: row.endedAt, skill, word, first, language: row.practiceLanguage });
    }
  }
  return events;
}

function wordsLearned(events, start, end) {
  return events.reduce((sum, event) => sum + Number(event.first && event.at >= start && event.at <= end), 0);
}

function groupTargets(events) {
  const targets = new Map();
  for (const item of events) {
    const key = (item.language || 'unknown') + '/' + item.id;
    const row = targets.get(key) || { id: item.id, language: item.language, matched: 0, scored: 0, first: false };
    row.matched += item.matched;
    row.scored += item.scored;
    row.first ||= item.first;
    targets.set(key, row);
  }
  return [...targets.values()];
}

function vocabularyTrend(events, { now, days, skill = 'all' }) {
  const start = days ? now - days * DAY_MS : 0;
  const span = (days === 7 ? 1 : 7) * DAY_MS;
  const matches = events.filter((item) => item.at >= start && item.at <= now && (skill === 'all' || item.skill === skill));
  const points = new Map();
  const words = new Set();
  const practiced = new Set();
  for (const item of matches) {
    const index = Math.floor(Math.max(0, now - item.at - 1) / span);
    if (!points.has(index)) points.set(index, []);
    points.get(index).push(item);
    if (item.first) words.add(item.word);
    if (item.word) practiced.add(item.word);
  }
  // All-time history may contain a long gap. Keep only recorded weeks then.
  const indices = days ? Array.from({ length: Math.ceil(days * DAY_MS / span) }, (_, i) => i)
    : [...points.keys()].sort((a, b) => a - b);
  const buckets = indices.reverse().map((index) => {
    const rows = points.get(index) || [];
    const end = now - index * span;
    return { start: Math.max(start, end - span + 1), end, targets: groupTargets(rows),
      learned: rows.filter((row) => row.first).length };
  });
  const review = groupTargets(matches).filter((r) => r.scored > r.matched)
    .sort((a, b) => (b.scored - b.matched) - (a.scored - a.matched));
  return { buckets, review, dataPoints: points.size, practiced: practiced.size, learned: words.size,
    total: new Set(events.filter((e) => e.first && e.at <= now).map((e) => e.word)).size };
}

// Only direct sound/syllable prompts provide evidence about a letter. Never
// assign the score of a whole word to each character of its spelling.
const letters = {
  aa: ['A', 'آ'], ee: ['E', 'ی'], oo: ['O', 'و'], ba: ['B', 'ب'], ma: ['M', 'م'],
  pa: ['P', 'پ'], ta: ['T', 'ت'], da: ['D', 'د'], na: ['N', 'ن'],
};
function soundAccuracy(events, start, end) {
  const grouped = new Map();
  for (const event of events) {
    if (event.skill !== 'sounds' || !event.scored || event.at < start || event.at > end) continue;
    const sound = event.id.split('-')[0];
    if (!Object.prototype.hasOwnProperty.call(letters, sound)) continue;
    const language = event.language || 'unknown';
    const key = language + '/' + sound;
    const entry = grouped.get(key) || { sound, language, letters: letters[sound], scored: 0, matched: 0 };
    entry.scored += event.scored;
    entry.matched += event.matched;
    grouped.set(key, entry);
  }
  return [...grouped.values()].sort((a, b) => a.sound.localeCompare(b.sound));
}

function firstLevels(history) {
  const levels = {};
  for (const row of history) {
    if (!Object.values(ACTIVITIES).includes(row.activity) || levels[row.activity] || row.partial || !row.level) continue;
    levels[row.activity] = { level: row.level, at: row.endedAt };
  }
  return levels;
}

module.exports = { learningHistory, vocabularyEvents, vocabularyTrend, wordsLearned, soundAccuracy, firstLevels };
