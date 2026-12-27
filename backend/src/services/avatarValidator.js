const { badRequest } = require('../utils/httpError');
const { AVATAR, validateAvatarFields } = require('../shared/avatarPolicy');
const { containsBlockedWord } = require('../shared/avatarNames');

const ALLOWED_KEYS = new Set(['name', 'background', 'appearance']);
const messages = {
  nameLength: `Avatar name must be between ${AVATAR.NAME_MIN} and ${AVATAR.NAME_MAX} characters (UC-6)`,
  nameChars: 'Avatar name can only contain English or Urdu letters and spaces',
  nameOneScript: 'Avatar name must use one script only (English or Urdu)',
  nameBlocked: 'Avatar name contains disallowed wording (BR-9)',
  background: `Avatar background must be one of: ${AVATAR.BACKGROUNDS.join(', ')}`,
  appearance: 'Choose a valid Doctor outfit and accessories',
  capNeedsScrubs: 'Choose blue or green scrubs or remove the scrub cap'
};

function validateAvatarInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Avatar payload must be an object');
  }
  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) throw badRequest(`Field '${key}' is not allowed in avatar payload`);
  }
  const result = validateAvatarFields({ ...input, background: input.background === undefined ? 'none' : input.background });
  if (!result.ok) throw badRequest(messages[Object.values(result.errors)[0]]);
  return result.value;
}

module.exports = {
  AVATAR_NAME_MIN: AVATAR.NAME_MIN,
  AVATAR_NAME_MAX: AVATAR.NAME_MAX,
  ALLOWED_BACKGROUNDS: AVATAR.BACKGROUNDS,
  containsBlockedWord,
  validateAvatarInput
};
