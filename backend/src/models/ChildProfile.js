const { getSupabase, throwIfSupabaseError } = require('../config/db');
const { validateAvatarInput } = require('../services/avatarValidator');
const { DEFAULT_APPEARANCE, isDefaultAppearance } = require('../shared/avatarPolicy');
const { badRequest, httpError } = require('../utils/httpError');
const { CHILD_AGE, CHILD_NAME_MAX_LENGTH, PROFILE_LIMIT, validateChildFields } = require('../shared/childProfilePolicy');

const profileErrors = {
  nameRequired: 'Child name is required',
  nameTooLong: `Child name must be ${CHILD_NAME_MAX_LENGTH} characters or fewer`,
  ageRange: `Child age must be an integer between ${CHILD_AGE.MIN} and ${CHILD_AGE.MAX} (BR-1)`,
  languageRequired: "Language must be 'en' or 'ur'"
};

function validateProfileFields({ name, age, language }, options) {
  // Older API clients can submit a numeric string. The mobile picker supplies an integer.
  const fields = { name, age: typeof age === 'string' ? Number(age) : age, language };
  const result = validateChildFields(fields, options);
  if (!result.ok) throw badRequest(profileErrors[Object.values(result.errors)[0]]);
  return result.value;
}

/**
 * Maps a child_profiles database row to the API response shape expected by the app.
 */
function toResponse(row) {
  const appearance = {
    outfit: row.avatar_outfit ?? DEFAULT_APPEARANCE.outfit,
    glasses: row.avatar_glasses ?? DEFAULT_APPEARANCE.glasses,
    cap: row.avatar_cap ?? DEFAULT_APPEARANCE.cap,
    stethoscope: row.avatar_stethoscope ?? DEFAULT_APPEARANCE.stethoscope
  };
  return {
    id: row.id,
    _id: row.id,
    guardian: row.guardian_id,
    name: row.name,
    age: row.age,
    language: row.language,
    avatar: {
      name: row.avatar_name ?? null,
      background: row.avatar_background || 'none',
      ...(isDefaultAppearance(appearance) ? {} : { appearance })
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
  const limitReached = () => httpError(409, `A parent can have up to ${PROFILE_LIMIT} child profiles`);
  const existing = await db.from('child_profiles').select('id').eq('guardian_id', guardianId).limit(PROFILE_LIMIT);
  throwIfSupabaseError(existing.error);
  if (existing.data?.length >= PROFILE_LIMIT) throw limitReached();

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
async function writeOwnedProfile(query, id, guardianId, version, columns) {
  let owned = query.eq('id', id).eq('guardian_id', guardianId);
  if (version !== undefined) {
    if (typeof version !== 'string' || !Number.isFinite(Date.parse(version))) {
      throw badRequest('Invalid profile version');
    }
    owned = owned.eq('updated_at', version);
  }

  const { data, error } = await owned.select(columns).maybeSingle();
  throwIfSupabaseError(error);
  if (!data && version && await findByIdForGuardian(id, guardianId)) {
    throw httpError(409, 'Child profile has changed');
  }
  return data;
}

async function updateForGuardian(id, guardianId, updates) {
  const fields = validateProfileFields(updates || {}, { partial: true });
  if (Object.keys(fields).length === 0) {
    throw badRequest('At least one profile field (name, age, language) is required');
  }

  const query = getSupabase().from('child_profiles').update({ ...fields, updated_at: new Date().toISOString() });
  const data = await writeOwnedProfile(query, id, guardianId, updates.expectedUpdatedAt, '*');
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
      // Older phones only send name and background. Preserve their other
      // settings unless the client explicitly sends a full appearance.
      ...(avatar.appearance && {
        avatar_outfit: avatar.appearance.outfit,
        avatar_glasses: avatar.appearance.glasses,
        avatar_cap: avatar.appearance.cap,
        avatar_stethoscope: avatar.appearance.stethoscope
      }),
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
  const data = await writeOwnedProfile(query, id, guardianId, version, 'id');
  return data ? { id: data.id, deleted: true } : null;
}

module.exports = {
  findByGuardian,
  findByIdForGuardian,
  create,
  updateForGuardian,
  updateAvatarForGuardian,
  removeForGuardian
};
