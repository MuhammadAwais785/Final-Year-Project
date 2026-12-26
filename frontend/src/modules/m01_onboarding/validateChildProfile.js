import { validateChildFields } from '../../../../backend/src/shared/childProfilePolicy';
import { CHILD_PROFILE_TEXT } from './childProfileText';

// The form shows all field errors together in the parent's selected language.
export function validateChildProfile(fields, messageLanguage = 'en') {
  const result = validateChildFields(fields);
  if (result.ok) return result;
  const text = CHILD_PROFILE_TEXT[messageLanguage]?.errors || CHILD_PROFILE_TEXT.en.errors;
  const errors = {};
  for (const [field, code] of Object.entries(result.errors)) errors[field] = text[code];
  return { ok: false, errors };
}
