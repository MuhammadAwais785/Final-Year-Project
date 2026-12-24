import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { forgotPassword, resetPassword, verifyEmail } from '../../api/auth';
import ActionButton from '../../components/ActionButton';
import LanguageToggle from '../../components/LanguageToggle';
import OptionPicker from '../../components/OptionPicker';
import TextField from '../../components/TextField';
import { useAuth } from '../../context/AuthContext';
import { useLanguage, useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import { AUTH_TEXT } from './authText';
import {
  validateEmailOnly,
  validateLogin,
  validateRegister,
  validateResetPassword,
} from './validateAuth';

function mapApiError(error, apiErrors, { isForgotConfirm = false, isVerify = false, isRegister = false } = {}) {
  const status = error?.response?.status;
  if (status === 401) return apiErrors.invalidCredentials;
  if (status === 409) return apiErrors.emailExists;
  if (status === 429) return apiErrors.rateLimited;
  if (isRegister && status >= 500) return apiErrors.verificationUnavailable;
  if (status === 403 && error?.response?.data?.message) return error.response.data.message;
  if (status === 400) {
    if (isVerify) return apiErrors.invalidVerificationCode;
    if (isForgotConfirm) return apiErrors.invalidResetCode;
    if (error?.response?.data?.message) return error.response.data.message;
  }
  return apiErrors.network;
}

/**
 * Guardian Login, Registration, and Forgot-Password screen (DESIGN.md, UI-8).
 * Supports single-language English / Urdu switching and inline field validation.
 */
export default function LoginScreen({ language: languageProp }) {
  const lang = useScreenLanguage(languageProp);
  const { setLanguage } = useLanguage();
  const t = AUTH_TEXT[lang];
  const { login, register } = useAuth();

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'verify' | 'forgot'
  const [registrationId, setRegistrationId] = useState(null);
  const [forgotStage, setForgotStage] = useState('request'); // 'request' | 'confirm'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const busyRef = useRef(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setRegistrationId(null);
    setForgotStage('request');
    if (!(mode === 'verify' && nextMode === 'register')) {
      setName('');
      setPassword('');
      setConfirmPassword('');
    }
    setResetCode('');
    setShowPassword(false);
    setErrors({});
    setServerError(null);
    setInfoMessage(null);
  };

  const clearFieldError = (field) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (serverError) setServerError(null);
  };

  const requestVerification = async (details) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);
    setErrors({});
    setServerError(null);
    setInfoMessage(null);
    try {
      const result = await register({ ...details, language: lang });
      setRegistrationId(result.registrationId);
      setEmail(details.email);
      setName(details.name);
      setShowPassword(false);
      setMode('verify');
      setResetCode('');
      setInfoMessage(t.verificationSentInfo);
    } catch (error) {
      setServerError(mapApiError(error, t.apiErrors, { isRegister: true }));
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const submit = async () => {
    if (busyRef.current) return;

    if (mode === 'verify') {
      if (!/^\d{6}$/.test(resetCode)) {
        setErrors({ code: t.errors.verificationCodeRequired });
        return;
      }
      busyRef.current = true;
      setSubmitting(true);
      setErrors({});
      setServerError(null);
      setInfoMessage(null);
      try {
        const response = await verifyEmail({ email, registrationId, code: resetCode });
        if (!response?.data?.verified) throw new Error('Email verification failed');
        try {
          await login({ email, password });
        } catch {
          // The code has been consumed. A sign-in retry does not require another code.
          switchMode('login');
          setInfoMessage(t.verifiedSignIn);
        }
      } catch (error) {
        setServerError(mapApiError(error, t.apiErrors, { isVerify: true }));
      } finally {
        busyRef.current = false;
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'forgot') {
      if (forgotStage === 'request') {
        const check = validateEmailOnly(email, lang);
        if (!check.ok) {
          setErrors(check.errors);
          setServerError(null);
          return;
        }
        busyRef.current = true;
        setSubmitting(true);
        setErrors({});
        setServerError(null);
        try {
          await forgotPassword(check.value.email);
          setForgotStage('confirm');
          setInfoMessage(t.codeSentInfo);
        } catch (error) {
          setServerError(mapApiError(error, t.apiErrors));
        } finally {
          busyRef.current = false;
          setSubmitting(false);
        }
        return;
      }

      const check = validateResetPassword({ email, code: resetCode, newPassword: password }, lang);
      if (!check.ok) {
        setErrors(check.errors);
        setServerError(null);
        return;
      }
      busyRef.current = true;
      setSubmitting(true);
      setErrors({});
      setServerError(null);
      try {
        await resetPassword(check.value);
        setMode('login');
        setForgotStage('request');
        setResetCode('');
        setPassword('');
        setInfoMessage(t.resetDoneInfo);
      } catch (error) {
        setServerError(mapApiError(error, t.apiErrors, { isForgotConfirm: true }));
      } finally {
        busyRef.current = false;
        setSubmitting(false);
      }
      return;
    }

    const isRegister = mode === 'register';
    const check = isRegister
      ? validateRegister({ name, email, password, confirmPassword }, lang)
      : validateLogin({ email, password }, lang);

    if (!check.ok) {
      setErrors(check.errors);
      setServerError(null);
      return;
    }
    if (isRegister) return requestVerification(check.value);

    busyRef.current = true;
    setSubmitting(true);
    setErrors({});
    setServerError(null);
    setInfoMessage(null);

    try {
      await login(check.value);
    } catch (error) {
      setServerError(mapApiError(error, t.apiErrors));
    } finally {
      busyRef.current = false;
      setSubmitting(false);
    }
  };

  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const isVerify = mode === 'verify';
  const rtl = lang === 'ur';

  let submitLabel = submitting ? t.signingIn : t.signIn;
  if (isVerify) {
    submitLabel = submitting ? t.verifyingEmail : t.verifyEmail;
  } else if (isRegister) {
    submitLabel = submitting ? t.sendingCode : t.sendVerification;
  } else if (isForgot) {
    submitLabel = forgotStage === 'request'
      ? (submitting ? t.sendingCode : t.sendCode)
      : (submitting ? t.resettingPassword : t.resetSubmit);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <LanguageToggle style={styles.toggle} language={lang} onChange={setLanguage} />

        <View style={styles.brand}>
          <View style={styles.brandIcon}><Text style={styles.brandIconText}>{'\u{1F5E3}︎'}</Text></View>
          <Text accessibilityRole="header" style={[textStyle('headlineMd', lang), styles.title]}>{t.appName}</Text>
          <Text style={[textStyle('body', lang), styles.subtitle]}>{t.subtitle}</Text>
        </View>

        {!isForgot && !isVerify && (
          <OptionPicker
            options={[
              { label: t.modes.login, value: 'login' },
              { label: t.modes.register, value: 'register' },
            ]}
            value={mode}
            onChange={(value) => { if (!busyRef.current) switchMode(value); }}
            language={lang}
          />
        )}

        <View style={styles.card}>
          {isForgot && (
            <View style={styles.forgotHeader}>
              <Text style={[textStyle('headlineSm', lang), styles.forgotTitle]}>{t.forgotHeading}</Text>
              <Text style={[textStyle('body', lang), styles.subtitle]}>
                {forgotStage === 'request' ? t.forgotIntro : t.forgotConfirmIntro}
              </Text>
            </View>
          )}

          {isVerify && (
            <View style={styles.forgotHeader}>
              <Text style={[textStyle('headlineSm', lang), styles.forgotTitle]}>{t.verifyHeading}</Text>
              <Text style={[textStyle('body', lang), styles.subtitle]}>{t.verifyIntro}</Text>
            </View>
          )}

          {isRegister && (
            <TextField
              testID="auth-name"
              editable={!submitting}
              label={t.nameLabel}
              placeholder={t.namePlaceholder}
              value={name}
              onChangeText={(v) => { setName(v); clearFieldError('name'); }}
              error={errors.name}
              language={lang}
              autoCapitalize="words"
            />
          )}

          <TextField
            testID="auth-email"
            editable={!isVerify && !submitting}
            label={t.emailLabel}
            placeholder={t.emailPlaceholder}
            value={email}
            onChangeText={(v) => { setEmail(v); clearFieldError('email'); }}
            error={errors.email}
            language={lang}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />

          {isVerify && (
            <Pressable testID="change-signup-email" onPress={() => switchMode('register')} disabled={submitting} accessibilityRole="button" style={styles.centerLink}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.changeEmail}</Text>
            </Pressable>
          )}

          {(isVerify || (isForgot && forgotStage === 'confirm')) && (
            <TextField
              testID={isVerify ? 'auth-verification-code' : 'auth-reset-code'}
              editable={!submitting}
              label={isVerify ? t.verificationCodeLabel : t.resetCodeLabel}
              placeholder={isVerify ? t.verificationCodePlaceholder : t.resetCodePlaceholder}
              value={resetCode}
              onChangeText={(v) => { setResetCode(v.replace(/\D/g, '').slice(0, 6)); clearFieldError('code'); }}
              error={errors.code}
              language={lang}
              keyboardType="number-pad"
            />
          )}

          {isVerify && (
            <Pressable
              testID="resend-verification-code"
              onPress={() => requestVerification({ name, email, password })}
              disabled={submitting}
              accessibilityRole="button"
              style={styles.centerLink}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.resendVerification}</Text>
            </Pressable>
          )}

          {(!isForgot || forgotStage === 'confirm') && !isVerify && (
            <View>
              <TextField
                testID="auth-password"
                editable={!submitting}
                label={isForgot ? t.newPasswordLabel : t.passwordLabel}
                placeholder={t.passwordPlaceholder}
                value={password}
                onChangeText={(v) => { setPassword(v); clearFieldError('password'); }}
                error={errors.password}
                language={lang}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <Pressable
                testID="toggle-password"
                onPress={() => setShowPassword((s) => !s)}
                accessibilityRole="button"
                style={[styles.showToggle, rtl && styles.showToggleRtl]}>
                <Text style={[textStyle('label', lang), styles.link]}>
                  {showPassword ? t.hide : t.show}
                </Text>
              </Pressable>
            </View>
          )}

          {isRegister && (
            <TextField
              testID="auth-confirm-password"
              editable={!submitting}
              label={t.confirmPasswordLabel}
              placeholder={t.confirmPasswordPlaceholder}
              value={confirmPassword}
              onChangeText={(v) => { setConfirmPassword(v); clearFieldError('confirmPassword'); }}
              error={errors.confirmPassword}
              language={lang}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
          )}

          {infoMessage && (
            <View testID="auth-info-banner" style={styles.infoBanner} accessibilityLiveRegion="polite">
              <Text style={[textStyle('label', lang), styles.infoText]}>{infoMessage}</Text>
            </View>
          )}

          {serverError && (
            <View testID="auth-error-banner" style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={[textStyle('label', lang), styles.bannerText]}>{serverError}</Text>
            </View>
          )}

          <ActionButton
            testID="auth-submit"
            title={submitLabel}
            disabled={submitting}
            onPress={submit}
            language={lang}
          />

          {mode === 'login' && (
            <Pressable
              testID="forgot-password-link"
              disabled={submitting}
              onPress={() => switchMode('forgot')}
              accessibilityRole="button"
              style={styles.centerLink}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.forgotLink}</Text>
            </Pressable>
          )}

          {isForgot && (
            <Pressable
              testID="back-to-signin-link"
              disabled={submitting}
              onPress={() => switchMode('login')}
              accessibilityRole="button"
              style={styles.centerLink}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.backToSignIn}</Text>
            </Pressable>
          )}

          {isVerify && (
            <Pressable testID="verification-back-to-signin" onPress={() => switchMode('login')} disabled={submitting} accessibilityRole="button" style={styles.centerLink}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.backToSignIn}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.lg },
  toggle: { alignSelf: 'flex-end' },
  brand: { alignItems: 'center', gap: spacing.xs },
  brandIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandIconText: { fontSize: 22, color: colors.primary },
  title: { color: colors.text, textAlign: 'center' },
  subtitle: { color: colors.textMuted, textAlign: 'center' },
  forgotHeader: { gap: spacing.xs, alignItems: 'center' },
  forgotTitle: { color: colors.text, textAlign: 'center' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  showToggle: { alignSelf: 'flex-end', marginTop: spacing.xs, paddingVertical: spacing.xs },
  showToggleRtl: { alignSelf: 'flex-start' },
  centerLink: { alignSelf: 'center', paddingVertical: spacing.xs },
  link: { color: colors.primary },
  infoBanner: {
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  infoText: { color: colors.success },
  banner: {
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.errorLight,
  },
  bannerText: { color: colors.error },
});
