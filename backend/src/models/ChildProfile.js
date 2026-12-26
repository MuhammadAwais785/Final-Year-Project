const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { validateAvatarInput } = require('../services/avatarValidator');
const { badRequest, httpError } = require('../utils/httpError');

const MIN_AGE = 3;
const MAX_AGE = 7;
const MAX_NAME_LENGTH = 30;
const MAX_PROFILES = 5;
const LANGUAGES = new Set(['en', 'ur']);

/**
 * Validates and normalizes child profile fields against BR-1 (age 3-7) and UI-8 (en/ur).
 */
function validateProfileFields({ name, age, language }, { partial = false } = {}) {
  const payload = {};

  if (!partial || name !== undefined) {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed) throw badRequest('Child name is required');
    if (trimmed.length > MAX_NAME_LENGTH) {
      throw badRequest(`Child name must be ${MAX_NAME_LENGTH} characters or fewer`);
    }
    payload.name = trimmed;
  }

  if (!partial || age !== undefined) {
    const parsedAge = typeof age === 'number' || typeof age === 'string' ? Number(age) : NaN;
    if (!Number.isInteger(parsedAge) || parsedAge < MIN_AGE || parsedAge > MAX_AGE) {
      throw badRequest(`Child age must be an integer between ${MIN_AGE} and ${MAX_AGE} (BR-1)`);
    }
    payload.age = parsedAge;
  }

  if (!partial || language !== undefined) {
    if (!LANGUAGES.has(language)) {
      throw badRequest("Language must be 'en' or 'ur'");
    }
    payload.language = language;
  }

  return payload;
}

/**
 * Maps a child_profiles database row to the API response shape expected by the app.
 */
function toResponse(row) {
  return {
    id: row.id,
    _id: row.id,
    guardian: row.guardian_id,
    name: row.name,
    age: row.age,
    language: row.language,
    avatar: {
      name: row.avatar_name ?? null,
      background: row.avatar_background || 'none'
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function findByGuardian(guardianId) {
  const { data, error } = await getSupabase()
    .from('child_profiles')
    .select('*')
    .eq('guardian_id', guardianId)
    .order('created_at', { ascending: true });

  throwIfSupabaseError(error);
  return (data || []).map(toResponse);
}

async function findByIdForGuardian(id, guardianId) {
  const { data, error } = await getSupabase()
    .from('child_profiles')
    .select('*')
    .eq('id', id)
    .eq('guardian_id', guardianId)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toResponse(data) : null;
}

async function create({ guardianId, name, age, language }) {
  const fields = validateProfileFields({ name, age, language });
  const db = getSupabase();
  const limitReached = () => httpError(409, `A parent can have up to ${MAX_PROFILES} child profiles`);
  const existing = await db.from('child_profiles').select('id').eq('guardian_id', guardianId).limit(MAX_PROFILES);
  throwIfSupabaseError(existing.error);
  if (existing.data?.length >= MAX_PROFILES) throw limitReached();

  const { data, error } = await db
    .from('child_profiles')
    .insert({
      guardian_id: guardianId,
      avatar_name: null,
      avatar_background: 'none',
      ...fields
    })
    .select('*')
    .single();

  // The database serializes competing creates from different phones.
  if (error?.code === 'PT409' && error.message === 'child_profile_limit') throw limitReached();
  throwIfSupabaseError(error);
  return toResponse(data);
}

// Match the exact version shown to the parent. A stale phone should never
// overwrite a newly edited profile or remove one after its details changed.
function ownedVersion(query, id, guardianId, version) {
  const owned = query.eq('id', id).eq('guardian_id', guardianId);
  if (version === undefined) return owned;
  if (typeof version !== 'string' || !Number.isFinite(Date.parse(version))) {
    throw badRequest('Invalid profile version');
  }
  return owned.eq('updated_at', version);
}

async function updateForGuardian(id, guardianId, updates) {
  const fields = validateProfileFields(updates || {}, { partial: true });
  if (Object.keys(fields).length === 0) {
    throw badRequest('At least one profile field (name, age, language) is required');
  }

  const query = getSupabase().from('child_profiles').update({ ...fields, updated_at: new Date().toISOString() });
  const { data, error } = await ownedVersion(query, id, guardianId, updates.expectedUpdatedAt).select('*').maybeSingle();

  throwIfSupabaseError(error);
  if (!data && updates.expectedUpdatedAt && await findByIdForGuardian(id, guardianId)) {
    throw httpError(409, 'Child profile has changed');
  }
  return data ? toResponse(data) : null;
}

/**
 * Updates cosmetic Doctor avatar settings for one child (UC-6, BR-9).
 */
async function updateAvatarForGuardian(id, guardianId, avatarInput) {
  const avatar = validateAvatarInput(avatarInput);
  const { data, error } = await getSupabase()
    .from('child_profiles')
    .update({
      avatar_name: avatar.name,
      avatar_background: avatar.background,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .eq('guardian_id', guardianId)
    .select('*')
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toResponse(data) : null;
}

/**
 * Foreign keys cascade through sessions to attempts in the same transaction (migration v8).
 */
async function removeForGuardian(id, guardianId, version) {
  const query = getSupabase().from('child_profiles').delete();
  const { data, error } = await ownedVersion(query, id, guardianId, version).select('id').maybeSingle();

  throwIfSupabaseError(error);
  if (!data && version && await findByIdForGuardian(id, guardianId)) {
    throw httpError(409, 'Child profile has changed');
  }
  if (!data) return null;

  return { id: data.id, deleted: true };
}

module.exports = {
  MIN_AGE,
  MAX_AGE,
  findByGuardian,
  findByIdForGuardian,
  create,
  updateForGuardian,
  updateAvatarForGuardian,
  removeForGuardian,
  toResponse
};
