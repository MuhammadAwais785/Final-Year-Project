const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { httpError } = require('../utils/httpError');
const { applyLimitAndOffset, chunkArray, fetchAllPaged } = require('../utils/pagination');
const Session = require('./Session');

const ALLOWED_TRIGGER_TYPES = new Set(['sustained_stress', 'manual']);
const ALLOWED_KEYS = new Set([
  'clientId',
  'childId',
  'activity',
  'triggerType',
  'avgStress',
  'peakStress',
  'startedAt',
  'endedAt',
  'completed'
]);

function toOptionalIsoTimestamp(value, fieldName, required = false) {
  if (value === undefined || value === null) {
    if (required) throw httpError(400, `${fieldName} must be a valid timestamp`);
    return null;
  }
  const date = typeof value === 'number' ? new Date(value) : new Date(String(value || ''));
  if (Number.isNaN(date.getTime())) {
    throw httpError(400, `${fieldName} must be a valid timestamp`);
  }
  return date.toISOString();
}

function toOptionalUnitFloat(value, fieldName) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw httpError(400, `${fieldName} must be a number between 0 and 1`);
  }
  return value;
}

/**
 * Validates one M-07 calming break event against BR-20 / BR-25 (strictly no images/frames/audio).
 */
function validateBreakEvent(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw httpError(400, 'Each break event must be an object');
  }

  for (const key of Object.keys(record)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw httpError(400, `Field '${key}' is not allowed in break event payload (BR-25)`);
    }
  }

  const clientId = String(record.clientId || '').trim();
  const childId = String(record.childId || '').trim();
  if (!clientId) throw httpError(400, 'Break event clientId is required');
  if (!childId) throw httpError(400, 'Break event childId is required');

  const activity = record.activity === null || record.activity === undefined
    ? null
    : String(record.activity);
  if (activity !== null && !Session.ALLOWED_ACTIVITIES.has(activity)) {
    throw httpError(400, 'Break event activity is invalid');
  }

  const triggerType = record.triggerType === undefined ? 'sustained_stress' : String(record.triggerType);
  if (!ALLOWED_TRIGGER_TYPES.has(triggerType)) {
    throw httpError(400, "Break event triggerType must be 'sustained_stress' or 'manual'");
  }

  const avgStress = toOptionalUnitFloat(record.avgStress, 'avgStress');
  const peakStress = toOptionalUnitFloat(record.peakStress, 'peakStress');
  if (avgStress !== null && peakStress !== null && peakStress < avgStress) {
    throw httpError(400, 'peakStress cannot be lower than avgStress');
  }

  const startedAt = toOptionalIsoTimestamp(record.startedAt, 'startedAt', true);
  const endedAt = toOptionalIsoTimestamp(record.endedAt, 'endedAt', false);
  if (endedAt && Date.parse(endedAt) < Date.parse(startedAt)) {
    throw httpError(400, 'Break event endedAt cannot be before startedAt');
  }

  const completed = record.completed === undefined ? true : record.completed;
  if (typeof completed !== 'boolean') {
    throw httpError(400, 'Break event completed must be a boolean');
  }

  return {
    client_id: clientId,
    child_id: childId,
    activity,
    trigger_type: triggerType,
    avg_stress: avgStress,
    peak_stress: peakStress,
    started_at: startedAt,
    ended_at: endedAt,
    completed
  };
}

function requiresStressConsent(row) {
  return row.trigger_type === 'sustained_stress' || row.avg_stress !== null || row.peak_stress !== null;
}

function toResponse(row) {
  return {
    id: row.id,
    clientId: row.client_id,
    childId: row.child_id,
    activity: row.activity,
    triggerType: row.trigger_type || 'sustained_stress',
    avgStress: row.avg_stress ?? null,
    peakStress: row.peak_stress ?? null,
    startedAt: Date.parse(row.started_at),
    endedAt: row.ended_at ? Date.parse(row.ended_at) : null,
    completed: Boolean(row.completed),
    acknowledgedAt: row.acknowledged_at ? Date.parse(row.acknowledged_at) : null,
    createdAt: row.created_at
  };
}

function prepareBreakEvents(guardianId, records) {
  if (records === undefined) return [];
  if (!Array.isArray(records)) throw httpError(400, 'breakEvents must be an array');

  const byClientId = new Map();
  for (const record of records) {
    const normalized = validateBreakEvent(record);
    if (!byClientId.has(normalized.client_id)) {
      byClientId.set(normalized.client_id, { guardian_id: guardianId, ...normalized });
    }
  }
  return Array.from(byClientId.values());
}

async function upsertMissing(guardianId, preparedRows) {
  if (!preparedRows || preparedRows.length === 0) return 0;

  const { data, error } = await getSupabase()
    .from('break_events')
    .upsert(preparedRows, {
      onConflict: 'guardian_id,client_id',
      ignoreDuplicates: true
    })
    .select('id');

  throwIfSupabaseError(error);
  return (data || []).length;
}

async function findByClientId(guardianId, clientId) {
  const { data, error } = await getSupabase()
    .from('break_events')
    .select('*')
    .eq('guardian_id', guardianId)
    .eq('client_id', clientId)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toResponse(data) : null;
}

async function findRecentByGuardian(guardianId, { childId, unacknowledgedOnly = false, limit = 100, offset = 0 } = {}) {
  let query = getSupabase()
    .from('break_events')
    .select('*')
    .eq('guardian_id', guardianId);

  if (childId) query = query.eq('child_id', childId);

  query = query.order('started_at', { ascending: false });
  const { data, error } = await applyLimitAndOffset(query, limit, offset);

  throwIfSupabaseError(error);
  const mapped = (data || []).map(toResponse);
  return unacknowledgedOnly ? mapped.filter((b) => b.acknowledgedAt === null) : mapped;
}

/**
 * Fetches all stored break events for a guardian/child across pages.
 */
async function findAllByGuardian(guardianId, { childId, unacknowledgedOnly = false, pageSize = 500, maxRows = 10000 } = {}) {
  return fetchAllPaged(
    (offset, limit) => findRecentByGuardian(guardianId, { childId, unacknowledgedOnly, limit, offset }),
    { pageSize, maxRows }
  );
}

/**
 * Permanently deletes camera/stress-derived break events for a child while preserving manual breaks.
 */
async function removeStressDerivedByChild(guardianId, childId) {
  const { data, error } = await getSupabase()
    .from('break_events')
    .select('id, trigger_type, avg_stress, peak_stress')
    .eq('guardian_id', guardianId)
    .eq('child_id', childId);

  throwIfSupabaseError(error);
  const targetIds = (data || []).filter(requiresStressConsent).map((row) => row.id);
  if (targetIds.length === 0) return 0;

  let deleted = 0;
  for (const chunk of chunkArray(targetIds)) {
    const { data: removed, error: delError } = await getSupabase()
      .from('break_events')
      .delete()
      .eq('guardian_id', guardianId)
      .in('id', chunk)
      .select('id');

    throwIfSupabaseError(delError);
    deleted += (removed || []).length;
  }
  return deleted;
}

async function acknowledgeById(id, guardianId) {
  const nowIso = new Date().toISOString();
  const { data, error } = await getSupabase()
    .from('break_events')
    .update({ acknowledged_at: nowIso })
    .eq('id', id)
    .eq('guardian_id', guardianId)
    .select('*')
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toResponse(data) : null;
}

module.exports = {
  ALLOWED_TRIGGER_TYPES,
  ALLOWED_KEYS,
  validateBreakEvent,
  requiresStressConsent,
  prepareBreakEvents,
  upsertMissing,
  findByClientId,
  findRecentByGuardian,
  findAllByGuardian,
  removeStressDerivedByChild,
  acknowledgeById,
  toResponse
};
