const { containsBlockedWord } = require('./avatarNames');

// UC-6 / BR-9. Shared by Metro and the API. Old records have no appearance
// field, which keeps the original white coat and stethoscope.
const AVATAR = {
  NAME_MIN: 2,
  NAME_MAX: 20,
  BACKGROUNDS: ['none', 'sky', 'peach', 'mint'],
  OUTFITS: ['coat', 'blue', 'green'],
  ACCESSORIES: ['glasses', 'cap', 'stethoscope']
};
const DEFAULT_APPEARANCE = Object.freeze({ outfit: 'coat', glasses: false, cap: false, stethoscope: true });
const fields = Object.keys(DEFAULT_APPEARANCE);
const ALLOWED_NAME = /^[A-Za-zء-يً-ٟٮ-ۓٰۺ-ۿ ]+$/;

function appearanceError(appearance) {
  if (!appearance || typeof appearance !== 'object' || Array.isArray(appearance) ||
      !AVATAR.OUTFITS.includes(appearance.outfit) ||
      Object.keys(appearance).some((key) => !fields.includes(key)) ||
      AVATAR.ACCESSORIES.some((key) => typeof appearance[key] !== 'boolean')) return 'appearance';
  // The cap is part of a matching scrub set.
  if (appearance.cap && appearance.outfit === 'coat') return 'capNeedsScrubs';
  return null;
}

function isDefaultAppearance(appearance = DEFAULT_APPEARANCE) {
  return fields.every((key) => appearance?.[key] === DEFAULT_APPEARANCE[key]);
}

// A missing record, an old record without a wardrobe, and an explicit
// reset have different sync meanings. JSON property order has none.
function sameAvatar(left, right) {
  if (left === right) return true;
  if (!left || !right || left.name !== right.name || left.background !== right.background) return false;
  if (left.appearance === right.appearance) return true;
  if (!left.appearance || !right.appearance) return false;
  return fields.every((key) => left.appearance[key] === right.appearance[key]);
}

function validateAvatarFields({ name, background, appearance }) {
  const errors = {};
  const trimmed = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  const letters = trimmed.replace(/[ً-ٰٟـ\s]/g, '').length;
  if (trimmed) {
    if (letters < AVATAR.NAME_MIN || trimmed.length > AVATAR.NAME_MAX) errors.name = 'nameLength';
    else if (!ALLOWED_NAME.test(trimmed)) errors.name = 'nameChars';
    else if (/[A-Za-z]/.test(trimmed) && /[؀-ۿ]/.test(trimmed)) errors.name = 'nameOneScript';
    else if (containsBlockedWord(trimmed)) errors.name = 'nameBlocked';
  } else if (name != null && typeof name !== 'string') errors.name = 'nameChars';
  if (!AVATAR.BACKGROUNDS.includes(background)) errors.background = 'background';

  const value = { name: trimmed || null, background };
  if (appearance !== undefined) {
    const error = appearanceError(appearance);
    if (error) errors.appearance = error;
    else value.appearance = { ...appearance };
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

module.exports = { AVATAR, DEFAULT_APPEARANCE, sameAvatar, isDefaultAppearance, validateAvatarFields };
