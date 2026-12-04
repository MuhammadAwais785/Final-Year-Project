const { badRequest } = require('../utils/httpError');

const AVATAR_NAME_MIN = 2;
const AVATAR_NAME_MAX = 20;
const ALLOWED_BACKGROUNDS = ['none', 'sky', 'peach', 'mint'];
const BACKGROUND_SET = new Set(ALLOWED_BACKGROUNDS);
const ALLOWED_KEYS = new Set(['name', 'background']);
const ALLOWED_NAME_RE = /^[A-Za-zء-يً-ٟٮ-ۓٰۺ-ۿ ]+$/;

const BLOCKED_ANYWHERE = ['fuck', 'bitch', 'bastard', 'stupid', 'idiot'];
const BLOCKED_WHOLE_WORD = [
  'dumb', 'ugly', 'hate', 'kill', 'killer', 'moron', 'loser', 'sex', 'sexy', 'porn', 'damn', 'shit',
  'بیوقوف', 'احمق', 'گندا', 'بدتمیز', 'حرامی', 'کمینہ', 'خبیث', 'لعنت', 'مردود', 'بکواس'
];

const MARKS = /[ً-ٰٟ]/g;
const FOLD = { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ه': 'ہ', 'ة': 'ہ', 'ـ': '' };
const normalizeForFilter = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(MARKS, '')
    .replace(/[يىكهةـ]/g, (ch) => FOLD[ch]);

const WHOLE_NORMALIZED = BLOCKED_WHOLE_WORD.map(normalizeForFilter);
const ANYWHERE_NORMALIZED = BLOCKED_ANYWHERE.map(normalizeForFilter);

function containsBlockedWord(text) {
  const plain = normalizeForFilter(text);
  const words = plain.split(/\s+/).filter(Boolean);
  const tokens = words.length > 0 && words.every((w) => [...w].length === 1)
    ? [...words, words.join('')]
    : words;
  return (
    WHOLE_NORMALIZED.some((w) => tokens.includes(w)) ||
    ANYWHERE_NORMALIZED.some((w) => plain.replace(/\s+/g, '').includes(w))
  );
}

/**
 * Validates per-child Doctor avatar settings against UC-6 and BR-9.
 */
function validateAvatarInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Avatar payload must be an object');
  }

  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw badRequest(`Field '${key}' is not allowed in avatar payload`);
    }
  }

  const background = input.background === undefined ? 'none' : input.background;
  if (!BACKGROUND_SET.has(background)) {
    throw badRequest(`Avatar background must be one of: ${ALLOWED_BACKGROUNDS.join(', ')}`);
  }

  if (input.name !== undefined && input.name !== null && typeof input.name !== 'string') {
    throw badRequest('Avatar name must be a string or null');
  }

  const trimmed = typeof input.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : '';
  if (!trimmed) {
    return { name: null, background };
  }

  const letters = trimmed.replace(/[ً-ٰٟـ\s]/g, '').length;
  if (letters < AVATAR_NAME_MIN || trimmed.length > AVATAR_NAME_MAX) {
    throw badRequest(`Avatar name must be between ${AVATAR_NAME_MIN} and ${AVATAR_NAME_MAX} characters (UC-6)`);
  }
  if (!ALLOWED_NAME_RE.test(trimmed)) {
    throw badRequest('Avatar name can only contain English or Urdu letters and spaces');
  }
  if (/[A-Za-z]/.test(trimmed) && /[؀-ۿ]/.test(trimmed)) {
    throw badRequest('Avatar name must use one script only (English or Urdu)');
  }
  if (containsBlockedWord(trimmed)) {
    throw badRequest('Avatar name contains disallowed wording (BR-9)');
  }

  return { name: trimmed, background };
}

module.exports = {
  AVATAR_NAME_MIN,
  AVATAR_NAME_MAX,
  ALLOWED_BACKGROUNDS,
  containsBlockedWord,
  validateAvatarInput
};
