import { useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { forgotPassword, resetPassword, verifyEmail } from '../../api/auth';
import { useAuth } from '../../context/AuthContext';
import { AUTH_TEXT } from './authText';
import { validateEmailOnly, validateLogin, validateRegister, validateResetPassword } from './validateAuth';

const emptyFields = { name: '', email: '', password: '', confirmPassword: '', code: '' };

function requestError(error, action, text) {
  const { status, data } = error?.response || {};
  if (status === 401) return text.invalidCredentials;
  if (status === 409) return text.emailExists;
  if (status === 429) return text.rateLimited;
  if (action === 'register' && status >= 500) return text.verificationUnavailable;
  if (status === 400 && action === 'verify') return text.invalidVerificationCode;
  if (status === 400 && action === 'reset') return text.invalidResetCode;
  if ((status === 400 || status === 403) && data?.message) return data.message;
  return text.network;
}

export default function useAuthForm(initialMode, language) {
  const { login, register } = useAuth();
  const text = AUTH_TEXT[language];
  const [mode, setMode] = useState(initialMode);
  const [registrationId, setRegistrationId] = useState(null);
  const [forgotStage, setForgotStage] = useState('request');
  const [fields, setFields] = useState(emptyFields);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  function changeField(key, input) {
    const value = key === 'code' ? input.replace(/\D/g, '').slice(0, 6) : input;
    setFields((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
    if (serverError) setServerError(null);
  }

  function switchMode(next) {
    if (busy.current) return;
    Keyboard.dismiss();
    const editSignup = mode === 'verify' && next === 'register';
    setFields((prev) => editSignup ? { ...prev, code: '' } : { ...emptyFields, email: prev.email });
    setMode(next);
    setRegistrationId(null);
    setForgotStage('request');
    setShowPassword(false);
    setErrors({});
    setServerError(null);
    setInfoMessage(null);
  }

  // A second tap can arrive before React disables the button.
  async function run(action, operation, check) {
    if (busy.current) return;
    if (check && !check.ok) {
      setErrors(check.errors);
      setServerError(null);
      return;
    }
    busy.current = true;
    setSubmitting(true);
    setErrors({});
    setServerError(null);
    if (action !== 'reset') setInfoMessage(null);
    try {
      await operation(check?.value);
    } catch (error) {
      setServerError(requestError(error, action, text.apiErrors));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  }

  async function requestVerification({ name, email, password }) {
    const result = await register({ name, email, password, language });
    setRegistrationId(result.registrationId);
    setFields((prev) => ({ ...prev, name, email, code: '' }));
    setShowPassword(false);
    setMode('verify');
    setInfoMessage(text.verificationSentInfo);
  }

  async function verifySignup() {
    const { email, password, code } = fields;
    const response = await verifyEmail({ email, registrationId, code });
    if (!response?.data?.verified) throw new Error('Email verification failed');
    try {
      await login({ email, password });
    } catch {
      // Verification already succeeded. Only sign-in needs to be retried.
      Keyboard.dismiss();
      setRegistrationId(null);
      setFields({ ...emptyFields, email });
      setMode('login');
      setInfoMessage(text.verifiedSignIn);
    }
  }

  async function requestReset({ email }) {
    await forgotPassword(email);
    setForgotStage('confirm');
    setInfoMessage(text.codeSentInfo);
  }

  async function confirmReset(details) {
    await resetPassword(details);
    setFields({ ...emptyFields, email: fields.email });
    setMode('login');
    setForgotStage('request');
    setShowPassword(false);
    setInfoMessage(text.resetDoneInfo);
  }

  function submit() {
    if (busy.current) return;
    if (mode === 'verify') {
      if (!/^\d{6}$/.test(fields.code)) {
        setErrors({ code: text.errors.verificationCodeRequired });
        return;
      }
      return run('verify', verifySignup);
    }
    if (mode === 'register') return run('register', requestVerification, validateRegister(fields, language));
    if (mode === 'forgot') {
      if (forgotStage === 'request') return run('forgot', requestReset, validateEmailOnly(fields.email, language));
      const details = { email: fields.email, code: fields.code, newPassword: fields.password };
      return run('reset', confirmReset, validateResetPassword(details, language));
    }
    return run('login', login, validateLogin(fields, language));
  }

  return {
    mode, forgotStage, fields, errors, serverError, infoMessage, submitting, showPassword,
    changeField, switchMode, submit,
    resend: () => run('register', () => requestVerification(fields)),
    togglePassword: () => setShowPassword((visible) => !visible),
  };
}
