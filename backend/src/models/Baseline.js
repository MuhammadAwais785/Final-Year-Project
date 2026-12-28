const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { httpError } = require('../utils/httpError');
const { isSpeech, validateSpeech } = require('./speechBaseline');

const { MAX_ATTEMPTS, REASSESS_DAYS, DAY_MS, nextScreeningAt } = require('../shared/baselinePolicy');
const ALLOWED_RESULTS = new Set(['said', 'inconclusive', 'skipped']);
const ALLOWED_STATUSES = new Set(['incomplete', 'complete']);
const ALLOWED_KEYS = new Set([
  'baselineId',
  'childId',
  'checklistVersion',
  'speechSchema',
  'taskIds',
  'responses',
  'attempts',
  'baselineScore',
  'status',
  'startedAt',
  'completedAt'
]);

function toIsoTimestamp(value, fieldName) {
  const date = new Date(value);
  if (value === undefined || value === null || Number.isNaN(date.getTime())) {
    throw httpError(400, `${fieldName} must be a valid timestamp`);
  }
  return date.toISOString();
}

/**
 * Computes BR-6 30-day reassessment eligibility from the latest completed baseline.
 */
function computeEligibility(latestCompleted, now = Date.now()) {
  if (!latestCompleted?.completedAt) {
    return { canStart: true, daysRemaining: 0, nextAllowedAt: null };
  }
  const nextAllowedMs = nextScreeningAt(latestCompleted);
  if (!Number.isFinite(nextAllowedMs) || now >= nextAllowedMs) {
    return { canStart: true, daysRemaining: 0, nextAllowedAt: null };
  }
  return {
    canStart: false,
    daysRemaining: Math.ceil((nextAllowedMs - now) / DAY_MS),
    nextAllowedAt: new Date(nextAllowedMs).toISOString()
  };
}

/**
 * Validates a BaselineAssessment record against FR-2, BR-5, and BR-20 rules.
 */
function validateBaselineInput(input, expectedChildId) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw httpError(400, 'Baseline payload must be an object');
  }

  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw httpError(400, `Field '${key}' is not allowed in baseline payload (BR-20)`);
    }
  }

  const baselineId = String(input.baselineId || '').trim();
  const checklistVersion = String(input.checklistVersion || '').trim();
  if (!baselineId) throw httpError(400, 'baselineId is required');
  if (!checklistVersion) throw httpError(400, 'checklistVersion is required');
  const speech = isSpeech(checklistVersion);
  if (input.speechSchema !== undefined && (!speech || input.speechSchema !== 2)) {
    throw httpError(400, 'Unsupported speech schema');
  }
  if (speech) validateSpeech(input);
  else if (checklistVersion.startsWith('speech-')) throw httpError(400, 'Unsupported screening version');

  if (input.childId !== undefined && String(input.childId) !== String(expectedChildId)) {
    throw httpError(400, 'Baseline childId does not match route child');
  }

  if (!Array.isArray(input.taskIds) || input.taskIds.length === 0) {
    throw httpError(400, 'taskIds must be a non-empty array');
  }
  const taskIdSet = new Set();
  const taskIds = input.taskIds.map((id) => {
    const clean = String(id || '').trim();
    if (!clean) throw httpError(400, 'Each taskId must be a non-empty string');
    if (taskIdSet.has(clean)) throw httpError(400, `Duplicate taskId '${clean}'`);
    taskIdSet.add(clean);
    return clean;
  });

  if (!Array.isArray(input.responses)) {
    throw httpError(400, 'responses must be an array');
  }
  const seenResponseTaskIds = new Set();
  const responses = input.responses.map((r) => {
    if (!r || typeof r !== 'object' || Array.isArray(r)) {
      throw httpError(400, 'Each baseline response must be an object');
    }
    const taskId = String(r.taskId || '').trim();
    if (!taskId) throw httpError(400, 'Response taskId is required');
    if (!taskIdSet.has(taskId)) {
      throw httpError(400, `Response taskId '${taskId}' is not in taskIds`);
    }
    if (seenResponseTaskIds.has(taskId)) {
      throw httpError(400, `Duplicate response for taskId '${taskId}'`);
    }
    seenResponseTaskIds.add(taskId);
    if (!speech && (!ALLOWED_RESULTS.has(r.result) ||
        Object.keys(r).some((key) => !['taskId', 'result', 'attempts'].includes(key)))) {
      throw httpError(400, 'Invalid baseline response result');
    }
    if (!Number.isInteger(r.attempts) || r.attempts < 1 || r.attempts > MAX_ATTEMPTS) {
      throw httpError(400, `Response attempts must be between 1 and ${MAX_ATTEMPTS} (BR-5)`);
    }
    const response = { taskId, result: r.result, attempts: r.attempts };
    if (speech && r.clarity !== undefined) response.clarity = r.clarity;
    if (speech && r.responseMs !== undefined) response.responseMs = r.responseMs;
    return response;
  });

  if (!ALLOWED_STATUSES.has(input.status)) {
    throw httpError(400, "Baseline status must be 'incomplete' or 'complete'");
  }
  if (!Number.isInteger(input.attempts) || input.attempts < 1 || input.attempts > MAX_ATTEMPTS) {
    throw httpError(400, `attempts must be between 1 and ${MAX_ATTEMPTS}`);
  }

  let baselineScore = null;
  if (input.baselineScore !== null && input.baselineScore !== undefined) {
    if (!Number.isInteger(input.baselineScore) || input.baselineScore < 0 || input.baselineScore > 100) {
      throw httpError(400, 'baselineScore must be an integer between 0 and 100');
    }
    baselineScore = input.baselineScore;
  }

  const startedAt = toIsoTimestamp(input.startedAt, 'startedAt');
  let completedAt = null;
  if (input.status === 'complete') {
    completedAt = toIsoTimestamp(input.completedAt, 'completedAt');
  } else if (input.completedAt !== null && input.completedAt !== undefined) {
    completedAt = toIsoTimestamp(input.completedAt, 'completedAt');
  }

  if (completedAt && Date.parse(completedAt) < Date.parse(startedAt)) {
    throw httpError(400, 'completedAt cannot be before startedAt');
  }

  return {
    baseline_id: baselineId,
    checklist_version: checklistVersion,
    task_ids: taskIds,
    responses,
    attempts: input.attempts,
    baseline_score: baselineScore,
    status: input.status,
    started_at: startedAt,
    completed_at: completedAt
  };
}

function toResponse(row) {
  return {
    baselineId: row.baseline_id,
    childId: row.child_id,
    checklistVersion: row.checklist_version,
    taskIds: row.task_ids,
    responses: row.responses,
    attempts: row.attempts,
    baselineScore: row.baseline_score,
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at
  };
}

async function findLatestCompleted(guardianId, childId) {
  const { data, error } = await getSupabase()
    .from('baselines')
    .select('*')
    .eq('guardian_id', guardianId)
    .eq('child_id', childId)
    .eq('status', 'complete')
    .order('completed_at', { ascending: false })
    .limit(1);

  throwIfSupabaseError(error);
  return data?.length ? toResponse(data[0]) : null;
}

async function findByChild(guardianId, childId, now = Date.now()) {
  const { data, error } = await getSupabase()
    .from('baselines')
    .select('*')
    .eq('guardian_id', guardianId)
    .eq('child_id', childId)
    .order('started_at', { ascending: false });

  throwIfSupabaseError(error);
  const baselines = (data || []).map(toResponse);
  const latestCompleted = baselines
    .filter((b) => b.status === 'complete' && b.completedAt)
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0] || null;
  const inProgress = baselines.find((b) => b.status === 'incomplete') || null;
  const eligibility = computeEligibility(latestCompleted, now);

  return { latestCompleted, inProgress, baselines, eligibility };
}

/**
 * Saves or updates a baseline assessment, enforcing the 30-day re-assessment rule (BR-6).
 * Syncing the same baselineId again is idempotent.
 */
async function saveForChild(guardianId, childId, input) {
  const fields = validateBaselineInput(input, childId);

  const { data: existing, error: existingError } = await getSupabase()
    .from('baselines')
    .select('*')
    .eq('guardian_id', guardianId)
    .eq('baseline_id', fields.baseline_id)
    .maybeSingle();

  throwIfSupabaseError(existingError);

  if (existing && (existing.child_id !== childId || existing.checklist_version !== fields.checklist_version)) {
    throw httpError(409, 'Screening belongs to a different child or checklist');
  }
  if (existing && existing.status === 'complete') {
    return toResponse(existing);
  }
  if (existing && fields.status === 'incomplete') {
    const answered = existing.responses.length;
    if (answered > fields.responses.length ||
        (answered === fields.responses.length && existing.attempts >= fields.attempts)) {
      return toResponse(existing);
    }
  }

  if (fields.status === 'complete') {
    const latestCompleted = await findLatestCompleted(guardianId, childId);
    if (latestCompleted?.completedAt && latestCompleted.baselineId !== fields.baseline_id &&
        Date.parse(fields.started_at) < nextScreeningAt(latestCompleted)) {
      throw httpError(409, `A new baseline assessment is allowed once every ${REASSESS_DAYS} days (BR-6)`);
    }
  }

  if (existing) {
    const { data, error } = await getSupabase()
      .from('baselines')
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .eq('status', 'incomplete')
      .eq('updated_at', existing.updated_at)
      .select('*')
      .maybeSingle();

    throwIfSupabaseError(error);
    if (!data) throw httpError(409, 'Screening changed on another device');
    return toResponse(data);
  }

  const { data, error } = await getSupabase()
    .from('baselines')
    .insert({ guardian_id: guardianId, child_id: childId, ...fields })
    .select('*')
    .single();

  if (error?.code === '23505') throw httpError(409, 'Screening changed on another device');
  throwIfSupabaseError(error);
  return toResponse(data);
}

module.exports = { findByChild, findLatestCompleted, saveForChild };
