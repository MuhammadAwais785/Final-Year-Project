const { httpError } = require('../utils/httpError');
const tasks = require('./speechTasks.json');
const { MAX_ATTEMPTS, SPEECH_VERSIONS, isScored, speechBreakdown } = require('../shared/baselinePolicy');

const resultKeys = new Set(['taskId', 'result', 'attempts', 'clarity', 'responseMs']);
const outcomes = new Set(['said', 'incorrect', 'inconclusive', 'skipped']);
const isSpeech = (version) => Object.values(SPEECH_VERSIONS).includes(version);
const validNumber = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;

// Only the fixed task identifiers and derived measurements can enter the JSONB record.
function validateSpeech(input) {
  const { taskIds, responses, status, attempts, baselineScore, completedAt } = input;
  const complete = status === 'complete';
  if (!Array.isArray(taskIds) || taskIds.length !== tasks.length || tasks.some((id, i) => taskIds[i] !== id) ||
      !Array.isArray(responses) || responses.length > tasks.length || complete !== (responses.length === tasks.length) ||
      (complete && attempts !== 1) || (!complete && completedAt != null)) {
    throw httpError(400, 'Invalid screening progress');
  }
  responses.forEach((r, index) => {
    if (!r || r.taskId !== tasks[index] || !outcomes.has(r.result) ||
        Object.keys(r).some((key) => !resultKeys.has(key)) ||
        (['incorrect', 'inconclusive'].includes(r.result) && r.attempts !== MAX_ATTEMPTS)) {
      throw httpError(400, 'Invalid screening answer');
    }
    if (isScored(r)) {
      if (!validNumber(r.clarity, 100) || (r.responseMs !== undefined && !validNumber(r.responseMs, 6000))) {
        throw httpError(400, 'Invalid screening measurement');
      }
    } else if (r.clarity !== undefined || r.responseMs !== undefined) {
      throw httpError(400, 'Unscored answers cannot have measurements');
    }
  });
  const expected = complete ? speechBreakdown(responses).score : null;
  if (baselineScore !== expected) throw httpError(400, 'Screening score does not match answers');
}

module.exports = { isSpeech, validateSpeech };
