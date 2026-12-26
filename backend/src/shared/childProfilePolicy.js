// FR-1 and BR-1/2. Keep UI labels, HTTP errors and database access out of these rules.
const CHILD_AGE = Object.freeze({ MIN: 3, MAX: 7 });
const CHILD_NAME_MAX_LENGTH = 30;
const PROFILE_LIMIT = 5;
const LANGUAGES = Object.freeze({ ENGLISH: 'en', URDU: 'ur' });
const allowedLanguages = new Set(Object.values(LANGUAGES));

function validateChildFields({ name, age, language }, { partial = false } = {}) {
  const value = {};
  const errors = {};

  if (!partial || name !== undefined) {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed) errors.name = 'nameRequired';
    else if (trimmed.length > CHILD_NAME_MAX_LENGTH) errors.name = 'nameTooLong';
    else value.name = trimmed;
  }
  if (!partial || age !== undefined) {
    if (!Number.isInteger(age) || age < CHILD_AGE.MIN || age > CHILD_AGE.MAX) errors.age = 'ageRange';
    else value.age = age;
  }
  if (!partial || language !== undefined) {
    if (!allowedLanguages.has(language)) errors.language = 'languageRequired';
    else value.language = language;
  }

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

module.exports = { CHILD_AGE, CHILD_NAME_MAX_LENGTH, PROFILE_LIMIT, LANGUAGES, validateChildFields };
