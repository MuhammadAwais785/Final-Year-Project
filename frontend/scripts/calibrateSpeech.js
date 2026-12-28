/* eslint-env node */
// Local review only. No recording, transcript or account data is required.
// Fit on calibration speakers only. Never update the shipped policy automatically.
const { readFileSync } = require('node:fs');
const { BANDS, LEVELS } = require('../../backend/src/shared/practiceCatalog');
const { classifyScore, policyKey, scoringPolicy, validCutoffs } = require('../src/modules/m04_speech_ai/speechPolicy');

const { SCORED_STATUSES: labels } = require('../../backend/src/shared/speechScoring');
const fields = ['language', 'task', 'band', 'level', 'speaker', 'split', 'expected', 'score'];

function groupTrials(trials) {
  if (!Array.isArray(trials) || !trials.length) throw new Error('Expected a non-empty trial array');
  const groups = new Map();
  const speakers = new Map();
  for (const [index, row] of trials.entries()) {
    if (!row || Object.keys(row).some((key) => !fields.includes(key)) ||
        !['en', 'ur'].includes(row.language) || !['word', 'imitation', 'colour', 'nature'].includes(row.task) ||
        !BANDS.includes(row.band) || !LEVELS.includes(row.level) ||
        !Number.isSafeInteger(row.speaker) || row.speaker < 1 ||
        !['calibration', 'validation'].includes(row.split) || !labels.includes(row.expected) ||
        !(row.score === null || (Number.isInteger(row.score) && row.score >= 0 && row.score <= 100))) {
      throw new Error('Invalid fields at trial ' + (index + 1));
    }
    if (speakers.has(row.speaker) && speakers.get(row.speaker) !== row.split) {
      throw new Error('Keep each speaker in one split across all groups');
    }
    speakers.set(row.speaker, row.split);
    const key = policyKey(row);
    if (!groups.has(key)) groups.set(key, { calibration: [], validation: [] });
    groups.get(key)[row.split].push(row);
  }
  return groups;
}

// Each label has the same weight even if most trials are correct answers.
// Show unscored examples separately so low coverage is visible.
function measure(rows, cutoffs) {
  const counts = labels.map(() => ({ scored: 0, correct: 0, unscored: 0 }));
  let falseAccepts = 0;
  let scored = 0;
  for (const { expected, score } of rows) {
    const count = counts[labels.indexOf(expected)];
    if (score === null) {
      count.unscored++;
      continue;
    }
    const actual = classifyScore(score, cutoffs);
    count.scored++;
    scored++;
    if (actual === expected) count.correct++;
    else if (actual === 'recognized') falseAccepts++;
  }
  const balancedAccuracy = counts.every((c) => c.scored > 0)
    ? counts.reduce((sum, c) => sum + c.correct / c.scored, 0) / counts.length
    : null;
  return { trials: rows.length, speakers: new Set(rows.map((r) => r.speaker)).size,
    coverage: rows.length ? scored / rows.length : null, balancedAccuracy, falseAccepts,
    byLabel: Object.fromEntries(labels.map((label, i) => [label, counts[i]])) };
}

function chooseCutoffs(rows, defaults) {
  const values = new Set([defaults.partial, defaults.correct, 100]);
  for (const row of rows) if (row.score > 0) values.add(row.score);
  let best = defaults;
  let result = measure(rows, defaults);
  if (result.balancedAccuracy === null) return null;
  for (const partial of values) {
    for (const correct of values) {
      const cutoffs = { partial, correct };
      if (!validCutoffs(cutoffs)) continue;
      const candidate = measure(rows, cutoffs);
      if (candidate.balancedAccuracy > result.balancedAccuracy ||
          (candidate.balancedAccuracy === result.balancedAccuracy && candidate.falseAccepts < result.falseAccepts)) {
        best = cutoffs;
        result = candidate;
      }
    }
  }
  return best;
}

function calibrateSpeech(trials) {
  const report = {};
  for (const [key, { calibration, validation }] of groupTrials(trials)) {
    const group = calibration[0] ?? validation[0];
    const { partial, correct } = scoringPolicy({ ...group, age: group.band });
    const current = { partial, correct };
    const candidate = chooseCutoffs(calibration, current);
    const validationResult = measure(validation, candidate ?? current);
    report[key] = {
      current, candidate,
      calibration: measure(calibration, candidate ?? current),
      validationCurrent: measure(validation, current),
      validationCandidate: candidate ? validationResult : null,
      missingLabels: !candidate || validationResult.balancedAccuracy === null,
    };
  }
  return report;
}

if (require.main === module) {
  try {
    const trials = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
    console.log(JSON.stringify(calibrateSpeech(trials), null, 2));
  } catch (error) {
    // Parsing and filesystem errors can contain input data or a file path.
    console.error(error instanceof SyntaxError || error.code ? 'Supply a readable trial JSON file.' : error.message);
    process.exitCode = 1;
  }
}

module.exports = { calibrateSpeech };
