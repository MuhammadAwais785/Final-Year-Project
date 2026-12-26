import { AUTH_LIMITS, AUTH_TEXT } from './authText';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const asText = (raw) => typeof raw === 'string' ? raw : '';
const errorCopy = (language) => AUTH_TEXT[language]?.errors || AUTH_TEXT.en.errors;

function emailFields(raw, text) {
  const email = asText(raw).trim().toLowerCase();
  const valid = email.length <= 254 && EMAIL_RE.test(email);
  return { email, errors: valid ? {} : { email: text.emailInvalid } };
}

function newPasswordError(password, text) {
  if (password.length < AUTH_LIMITS.PASSWORD_MIN_LENGTH) return text.passwordShort;
  if (password.length > AUTH_LIMITS.PASSWORD_MAX_LENGTH) return text.passwordTooLong;
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return text.passwordWeak;
  }
  return null;
}

function result(errors, value) {
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

export function validateEmailOnly(raw, language = 'en') {
  const { email, errors } = emailFields(raw, errorCopy(language));
  return result(errors, { email });
}

export function validateLogin(fields, language = 'en') {
  const text = errorCopy(language);
  const { email, errors } = emailFields(fields.email, text);
  const password = asText(fields.password);
  if (!password) errors.password = text.passwordRequired;
  return result(errors, { email, password });
}

export function validateRegister(fields, language = 'en') {
  const text = errorCopy(language);
  const { email, errors } = emailFields(fields.email, text);
  const name = asText(fields.name).trim();
  const password = asText(fields.password);
  const issue = newPasswordError(password, text);
  if (!name) errors.name = text.nameRequired;
  else if (name.length > AUTH_LIMITS.NAME_MAX_LENGTH) errors.name = text.nameTooLong;
  if (issue) errors.password = issue;
  if (asText(fields.confirmPassword) !== password) errors.confirmPassword = text.passwordMismatch;
  return result(errors, { name, email, password });
}

export function validateResetPassword(fields, language = 'en') {
  const text = errorCopy(language);
  const { email, errors } = emailFields(fields.email, text);
  const code = asText(fields.code).trim();
  const newPassword = asText(fields.newPassword);
  const issue = newPasswordError(newPassword, text);
  if (!code) errors.code = text.codeRequired;
  if (issue) errors.password = issue;
  return result(errors, { email, code, newPassword });
}
