const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { applyLimitAndOffset, fetchAllPaged } = require('../utils/pagination');
const Session = require('./Session');
const { validMood, total } = require('../shared/moodPolicy');

const ALLOWED_KEYS = new Set([
  'clientId',
  'childId',
  'activity',
  'avgStress',
  'peakStress',
  'sampleCount',
  'mood',
  'sessionClientId',
  'consentVersion',
  'at'
]);

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function validateStressUnit(value, fieldName) {
  const num = Number(value);
  if (typeof value !== 'number' || !Number.isFinite(num) || num < 0 || num > 1) {
    throw httpError(400, `${fieldName} must be a number between 0 and 1`);
  }
  return num;
}

/**
 * Validates one derived numeric stress summary against BR-20 and BR-25 (no images/frames).
 */
function validateStressSummary(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw httpError(400, 'Each stress summary must be an object');
  }

  for (const key of Object.keys(record)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw httpError(400, `Field '${key}' is not allowed in stress summary payload (BR-25)`);
    }
  }

  const clientId = String(record.clientId || '').trim();
  const childId = String(record.childId || '').trim();
  if (!clientId) throw httpError(400, 'Stress summary clientId is required');
  if (!childId) throw httpError(400, 'Stress summary childId is required');

  const activity = record.activity === null || record.activity === undefined
    ? null
    : String(record.activity);
  if (activity !== null && !Session.ALLOWED_ACTIVITIES.has(activity)) {
    throw httpError(400, 'Stress summary activity is invalid');
  }

  const avgStress = validateStressUnit(record.avgStress, 'avgStress');
  const peakStress = validateStressUnit(record.peakStress, 'peakStress');

  if (!Number.isInteger(record.sampleCount) || record.sampleCount < 1) {
    throw httpError(400, 'Stress summary sampleCount must be a positive integer');
  }

  const labelled = ['mood', 'sessionClientId', 'consentVersion'].some((key) => record[key] !== undefined);
  if (labelled && (!validMood(record.mood) || total(record.mood) !== record.sampleCount ||
      typeof record.sessionClientId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(record.sessionClientId) ||
      !Number.isInteger(record.consentVersion) || record.consentVersion < 1)) {
    throw httpError(400, 'Invalid mood summary');
  }
  const atDate = typeof record.at === 'number' ? new Date(record.at) : new Date(String(record.at || ''));
  if (record.at === undefined || record.at === null || Number.isNaN(atDate.getTime())) {
    throw httpError(400, 'Stress summary at must be a valid timestamp');
  }

  return {
    client_id: clientId,
    child_id: childId,
    activity,
    avg_stress: avgStress,
    peak_stress: peakStress,
    sample_count: record.sampleCount,
    ...(labelled ? { mood: record.mood, session_client_id: record.sessionClientId,
      consent_version: record.consentVersion } : {}),
    at: atDate.toISOString()
  };
}

function toResponse(row) {
  return {
    id: row.id,
    clientId: row.client_id,
    childId: row.child_id,
    activity: row.activity,
    avgStress: row.avg_stress,
    peakStress: row.peak_stress,
    sampleCount: row.sample_count,
    ...(row.mood ? { mood: row.mood, sessionClientId: row.session_client_id, consentVersion: row.consent_version } : {}),
    at: Date.parse(row.at)
  };
}

function prepareSummaries(guardianId, records) {
  if (records === undefined) return [];
  if (!Array.isArray(records)) throw httpError(400, 'stressSummaries must be an array');

  const byClientId = new Map();
  for (const record of records) {
    const normalized = validateStressSummary(record);
    if (!byClientId.has(normalized.client_id)) {
      byClientId.set(normalized.client_id, { guardian_id: guardianId, ...normalized });
    }
  }
  return Array.from(byClientId.values());
}

async function upsertMissing(guardianId, preparedRows) {
  if (!preparedRows || preparedRows.length === 0) return 0;

  const { data, error } = await getSupabase()
    .from('stress_summaries')
    .upsert(preparedRows, {
      onConflict: 'guardian_id,client_id',
      ignoreDuplicates: true
    })
    .select('id');

  throwIfSupabaseError(error);
  return (data || []).length;
}

async function findRecentByGuardian(guardianId, { childId, limit = 100, offset = 0 } = {}) {
  let query = getSupabase()
    .from('stress_summaries')
    .select('*')
    .eq('guardian_id', guardianId);

  if (childId) query = query.eq('child_id', childId);

  query = query.order('at', { ascending: false }).order('id', { ascending: false });
  const { data, error } = await applyLimitAndOffset(query, limit, offset);
  throwIfSupabaseError(error);
  return (data || []).map(toResponse);
}

/**
 * Fetches all stored stress summaries for a guardian/child across pages.
 */
async function findAllByGuardian(guardianId, { childId, pageSize = 500, maxRows = 10000 } = {}) {
  return fetchAllPaged(
    (offset, limit) => findRecentByGuardian(guardianId, { childId, limit, offset }),
    { pageSize, maxRows }
  );
}

/**
 * Permanently deletes all derived stress summaries for a child upon consent withdrawal.
 */
async function removeByChild(guardianId, childId) {
  const { data, error } = await getSupabase()
    .from('stress_summaries')
    .delete()
    .eq('guardian_id', guardianId)
    .eq('child_id', childId)
    .select('id');

  throwIfSupabaseError(error);
  return (data || []).length;
}

module.exports = {
  ALLOWED_KEYS,
  validateStressSummary,
  prepareSummaries,
  upsertMissing,
  findRecentByGuardian,
  findAllByGuardian,
  removeByChild,
  toResponse
};
