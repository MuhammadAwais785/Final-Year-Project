const { httpError } = require('../utils/httpError');
const tasks = require('./speechTasks.json');

const resultKeys = new Set(['taskId', 'result', 'attempts', 'clarity', 'responseMs']);
const outcomes = new Set(['said', 'incorrect', 'inconclusive', 'skipped']);
const isSpeech = (version) => version === 'speech-v2-en' || version === 'speech-v2-ur';
const validNumber = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;

// Only the fixed task identifiers and derived measurements can enter the JSONB record.
function validateSpeech(input, maxAttempts) {
  const { taskIds, responses, status, attempts, baselineScore, completedAt } = input;
  const complete = status === 'complete';
  if (!Array.isArray(taskIds) || taskIds.length !== tasks.length || tasks.some((id, i) => taskIds[i] !== id) ||
      !Array.isArray(responses) || responses.length > tasks.length || complete !== (responses.length === tasks.length) ||
      (complete && attempts !== 1) || (!complete && completedAt != null)) {
    throw httpError(400, 'Invalid screening progress');
  }
  let correct = 0;
  let scored = 0;
  responses.forEach((r, index) => {
    if (!r || r.taskId !== tasks[index] || !outcomes.has(r.result) ||
        Object.keys(r).some((key) => !resultKeys.has(key)) ||
        (['incorrect', 'inconclusive'].includes(r.result) && r.attempts !== maxAttempts)) {
      throw httpError(400, 'Invalid screening answer');
    }
    if (r.result === 'said' || r.result === 'incorrect') {
      if (!validNumber(r.clarity, 100) || (r.responseMs !== undefined && !validNumber(r.responseMs, 6000))) {
        throw httpError(400, 'Invalid screening measurement');
      }
      scored++;
      if (r.result === 'said') correct++;
    } else if (r.clarity !== undefined || r.responseMs !== undefined) {
      throw httpError(400, 'Unscored answers cannot have measurements');
    }
  });
  const expected = complete && scored ? Math.round(100 * correct / scored) : null;
  if (baselineScore !== expected) throw httpError(400, 'Screening score does not match answers');
}

module.exports = { isSpeech, validateSpeech };
