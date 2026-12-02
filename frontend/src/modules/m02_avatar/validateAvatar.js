import { AVATAR } from '../../utils/constants';
import { AVATAR_TEXT } from './avatarText';
import { containsBlockedWord } from './blockedWords';

// English letters, Urdu/Arabic-script letters and their marks, and spaces. Digits and symbols are left out (BR-9).
const ALLOWED_NAME = /^[A-Za-zء-يً-ٟٮ-ۓٰۺ-ۿ ]+$/;

/**
 * UC-6, BR-9: validates the Doctor's look. An empty name means "keep the default Doctor name" (stored as null).
 * Messages are in `messageLanguage` ('en' or 'ur', UI-8).
 * @returns {{ ok: true, value: { name: string|null, background } } | { ok: false, errors: object }}
 */
export function validateAvatar({ name, background } = {}, messageLanguage = 'en') {
  const text = (AVATAR_TEXT[messageLanguage] || AVATAR_TEXT.en).errors;
  const errors = {};
  const trimmed = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  const letters = trimmed.replace(/[ً-ٰٟـ\s]/g, '').length; // marks, tatweel and spaces are not letters

  if (trimmed) {
    if (letters < AVATAR.NAME_MIN || trimmed.length > AVATAR.NAME_MAX) errors.name = text.nameLength;
    else if (!ALLOWED_NAME.test(trimmed)) errors.name = text.nameChars;
    else if (/[A-Za-z]/.test(trimmed) && /[؀-ۿ]/.test(trimmed)) errors.name = text.nameOneScript;
    else if (containsBlockedWord(trimmed)) errors.name = text.nameBlocked;
  } else if (name != null && typeof name !== 'string') errors.name = text.nameChars;

  if (!AVATAR.BACKGROUNDS.includes(background)) errors.background = text.background;

  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, value: { name: trimmed || null, background } };
}
