const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { badRequest, httpError } = require('../utils/httpError');
const { attentionMode } = require('../shared/attentionPolicy');

const ALLOWED_KEYS = new Set([
  'childId',
  'audioLocalAllowed',
  'cameraAllowed',
  'derivedSyncAllowed',
  'attentionMode',
  'version',
  'updatedAt'
]);

function validateConsentInput(input, expectedChildId) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Consent payload must be an object');
  }

  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw badRequest(`Field '${key}' is not allowed in consent payload`);
    }
  }

  if (input.childId !== undefined && String(input.childId) !== String(expectedChildId)) {
    throw badRequest('Consent childId does not match route child');
  }

  if (typeof input.audioLocalAllowed !== 'boolean') {
    throw badRequest('audioLocalAllowed must be a boolean');
  }
  if (typeof input.cameraAllowed !== 'boolean') {
    throw badRequest('cameraAllowed must be a boolean');
  }
  const derivedSyncAllowed = input.derivedSyncAllowed === undefined ? false : input.derivedSyncAllowed;
  if (typeof derivedSyncAllowed !== 'boolean') {
    throw badRequest('derivedSyncAllowed must be a boolean');
  }
  const mode = attentionMode(input);
  if (input.attentionMode !== undefined && input.attentionMode !== mode) {
    throw badRequest('Attention history requires camera and microphone permission and a valid mode');
  }

  let updatedAt = new Date().toISOString();
  if (input.updatedAt !== undefined) {
    const parsed = new Date(input.updatedAt);
    if (Number.isNaN(parsed.getTime())) {
      throw badRequest('updatedAt must be a valid timestamp');
    }
    updatedAt = parsed.toISOString();
  }

  let version = null;
  if (input.version !== undefined) {
    if (!Number.isInteger(input.version) || input.version < 1) {
      throw badRequest('version must be a positive integer');
    }
    version = input.version;
  }

  return {
    audio_local_allowed: input.audioLocalAllowed,
    camera_allowed: input.cameraAllowed,
    derived_sync_allowed: derivedSyncAllowed,
    ...(mode !== 'off' ? { attention_mode: mode } : {}),
    version,
    updated_at: updatedAt
  };
}

function toResponse(row) {
  return {
    id: row.id,
    childId: row.child_id,
    audioLocalAllowed: row.audio_local_allowed,
    cameraAllowed: row.camera_allowed,
    derivedSyncAllowed: row.derived_sync_allowed,
    ...(['local', 'sync'].includes(row.attention_mode) ? { attentionMode: row.attention_mode } : {}),
    version: row.version,
    updatedAt: row.updated_at
  };
}

function childConsents(guardianId, childId) {
  return getSupabase()
    .from('consent_records')
    .select('*')
    .eq('guardian_id', guardianId)
    .eq('child_id', childId);
}

async function findLatestByChild(guardianId, childId) {
  const { data, error } = await childConsents(guardianId, childId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toResponse(data) : null;
}

async function findHistoryByChild(guardianId, childId) {
  const { data, error } = await childConsents(guardianId, childId).order('version', { ascending: false });
  throwIfSupabaseError(error);
  return (data || []).map(toResponse);
}

const MAX_VERSION_RETRIES = 4;

async function findByChildAndVersion(guardianId, childId, version) {
  const { data, error } = await childConsents(guardianId, childId)
    .eq('version', version)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toResponse(data) : null;
}

/**
 * Saves a versioned consent record for a child (FR-10, FR-16, BR-24).
 * Re-sending an already-stored version is idempotent for offline sync retries.
 */
async function saveForChild(guardianId, childId, input, expected) {
  const fields = validateConsentInput(input, childId);
  if (expected !== undefined) {
    if (!Number.isInteger(expected) || expected < 0 || !fields.version) throw badRequest('Invalid permission version');
    const { data, error } = await getSupabase().rpc('sync_consent', {
      p_guardian_id: guardianId, p_child_id: childId, p_expected: expected, p_choice: fields,
    });
    if (['PT409', '23505'].includes(error?.code)) throw httpError(409, 'Permissions changed on another device');
    throwIfSupabaseError(error);
    if (!data?.[0]) throw httpError(503, 'Permission update unavailable');
    return toResponse(data[0]);
  }

  for (let attempt = 0; attempt < MAX_VERSION_RETRIES; attempt += 1) {
    const latest = await findLatestByChild(guardianId, childId);

    if (latest && fields.version === latest.version) return latest;
    if (fields.version !== null && latest && fields.version < latest.version) {
      const existing = await findByChildAndVersion(guardianId, childId, fields.version);
      if (existing) return existing;
    }

    const nextVersion = fields.version !== null && (!latest || fields.version > latest.version)
      ? fields.version
      : (latest?.version || 0) + 1;

    const { data, error } = await getSupabase()
      .from('consent_records')
      .insert({
        guardian_id: guardianId,
        child_id: childId,
        audio_local_allowed: fields.audio_local_allowed,
        camera_allowed: fields.camera_allowed,
        derived_sync_allowed: fields.derived_sync_allowed,
        ...(fields.attention_mode ? { attention_mode: fields.attention_mode } : {}),
        version: nextVersion,
        updated_at: fields.updated_at
      })
      .select('*')
      .single();

    if (!error) {
      return toResponse(data);
    }

    if (error.code === '23505') {
      if (fields.version !== null && fields.version === nextVersion) {
        const raced = await findByChildAndVersion(guardianId, childId, fields.version);
        if (raced) return raced;
      }
      if (fields.version === null || attempt < MAX_VERSION_RETRIES - 1) {
        continue;
      }
    }

    throwIfSupabaseError(error);
  }

  throw httpError(409, 'Concurrent consent version conflict, please retry');
}

module.exports = {
  findLatestByChild,
  findHistoryByChild,
  saveForChild
};
