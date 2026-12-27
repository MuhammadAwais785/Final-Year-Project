import { validateAvatarFields } from '../../../../backend/src/shared/avatarPolicy';
import { AVATAR_TEXT } from './avatarText';

// The shared rules return field codes. Resolve them in the parent's language.
export function validateAvatar(input, language = 'en') {
  const result = validateAvatarFields(input ?? {});
  if (result.ok) return result;
  const messages = (AVATAR_TEXT[language] || AVATAR_TEXT.en).errors;
  const errors = {};
  for (const [field, code] of Object.entries(result.errors)) errors[field] = messages[code];
  return { ok: false, errors };
}
