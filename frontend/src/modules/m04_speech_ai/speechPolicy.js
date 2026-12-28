// BR-21 to BR-23. Provisional cutoffs for the current discrete similarity
// scores. They are not measured probabilities or age-specific norms.
const { LEVELS, contentBand } = require('../../../../backend/src/shared/practiceCatalog');
const { MIN_INDEPENDENT_SCORE } = require('../../../../backend/src/shared/speechScoring');

const SPEECH = Object.freeze({ CONFIDENCE_MIN: 0.6, SCORE_PASS: MIN_INDEPENDENT_SCORE, PARTIAL_MIN: 50 });
const IMITATION = Object.freeze({ PHONEME_PASS: 70, SYLLABLE_PASS: 70, WORD_PASS: 70 });
const imitationPass = [IMITATION.PHONEME_PASS, IMITATION.SYLLABLE_PASS, IMITATION.WORD_PASS];

// Copy reviewed entries here only after a separate speaker-held-out evaluation.
// Keys are language / task / content band (3, 4, 5–7) / difficulty.
const reviewed = Object.freeze({});

function validCutoffs(entry) {
  return Number.isInteger(entry?.partial) && Number.isInteger(entry?.correct) &&
    entry.partial > 0 && entry.partial < entry.correct &&
    entry.correct >= MIN_INDEPENDENT_SCORE && entry.correct <= 100;
}

function policyKey({ language, task, band, level }) {
  return [language, task, band, level].join('/');
}

function scoringPolicy({ language = 'en', age, task = 'word', level = 1 } = {}, overrides = reviewed) {
  const difficulty = LEVELS.includes(level) ? level : 1;
  const group = { language, task, band: contentBand(age), level: difficulty };
  const sound = task === 'imitation' || task === 'nature';
  const fallback = sound ? imitationPass[difficulty - 1] : SPEECH.SCORE_PASS;
  const entry = overrides[policyKey(group)];
  const valid = validCutoffs(entry);
  // Snapshot primitive values. No live configuration is read after the round starts.
  return Object.freeze({
    ...group,
    partial: valid ? entry.partial : SPEECH.PARTIAL_MIN,
    correct: valid ? entry.correct : fallback,
  });
}

function classifyScore(score, { partial, correct }) {
  if (!Number.isFinite(score) || score < 0 || score > 100) return 'inconclusive';
  if (score >= correct) return 'recognized';
  return score >= partial ? 'partial' : 'incorrect';
}

module.exports = { SPEECH, IMITATION, policyKey, scoringPolicy, classifyScore, validCutoffs };
