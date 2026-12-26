import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import ActionButton from '../../components/ActionButton';
import TextField from '../../components/TextField';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { AuthIcon, AuthTabs, PasswordToggle } from './AuthControls';
import AuthHeader, { AUTH_MAX_WIDTH } from './AuthHeader';
import { AUTH_TEXT } from './authText';
import useAuthForm from './useAuthForm';
import useRegistrationKeyboard from './useRegistrationKeyboard';
import { WELCOME_TEXT } from './welcomeText';

// Keep the keyboard boundary outside the safe area so the top inset is counted once.
function AuthFrame({ avoidKeyboard, children }) {
  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" enabled={avoidKeyboard}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        {children}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

/**
 * Guardian Login, Registration, and Forgot-Password screen (DESIGN.md, UI-8).
 * Supports single-language English / Urdu switching and inline field validation.
 */
export default function LoginScreen({ language: languageProp, initialMode = 'login', onViewIntro }) {
  const lang = useScreenLanguage(languageProp);
  const insets = useSafeAreaInsets();
  const t = AUTH_TEXT[lang];
  const {
    mode, forgotStage, fields, errors, serverError, infoMessage, submitting, showPassword,
    changeField, switchMode, submit, resend, togglePassword,
  } = useAuthForm(initialMode, lang);
  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const isVerify = mode === 'verify';
  const rtl = lang === 'ur';
  const keyboard = useRegistrationKeyboard(isRegister);
  const avoidKeyboard = isRegister || Platform.OS === 'android';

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
    <AuthFrame avoidKeyboard={avoidKeyboard}>
      <ScrollView {...keyboard.scrollProps} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={!avoidKeyboard} showsVerticalScrollIndicator={false}>
        <AuthHeader mode={mode} language={lang} disabled={submitting}
          onBack={() => switchMode(isVerify ? 'register' : 'login')} />
        <View onLayout={keyboard.onCardLayout} style={[styles.card, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          {!isForgot && !isVerify && (
            <AuthTabs mode={mode} language={lang} disabled={submitting}
              onChange={switchMode} />
          )}
          {(isForgot || isVerify) && (
            <View style={styles.forgotHeader}>
              <Text style={[textStyle('headlineSm', lang), styles.forgotTitle]}>
                {isVerify ? t.verifyHeading : t.forgotHeading}
              </Text>
              <Text style={[textStyle('body', lang), styles.subtitle]}>
                {isVerify ? t.verifyIntro : forgotStage === 'request' ? t.forgotIntro : t.forgotConfirmIntro}
              </Text>
            </View>
          )}

          {isRegister && (
            <TextField
              {...keyboard.name}
              outlined leading={<AuthIcon name="person" />}
              testID="auth-name"
              editable={!submitting}
              label={t.nameLabel}
              placeholder={t.namePlaceholder}
              value={fields.name}
              onChangeText={(value) => changeField('name', value)}
              error={errors.name}
              language={lang}
              autoCapitalize="words"
            />
          )}

          <TextField
            {...keyboard.email}
            outlined leading={<AuthIcon name="mail" />}
            testID="auth-email"
            editable={!isVerify && !submitting}
            label={t.emailLabel}
            placeholder={t.emailPlaceholder}
            value={fields.email}
            onChangeText={(value) => changeField('email', value)}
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
              outlined leading={<AuthIcon name="code" />}
              testID={isVerify ? 'auth-verification-code' : 'auth-reset-code'}
              editable={!submitting}
              label={isVerify ? t.verificationCodeLabel : t.resetCodeLabel}
              placeholder={isVerify ? t.verificationCodePlaceholder : t.resetCodePlaceholder}
              value={fields.code}
              onChangeText={(value) => changeField('code', value)}
              error={errors.code}
              language={lang}
              keyboardType="number-pad"
            />
          )}

          {isVerify && (
            <Pressable
              testID="resend-verification-code"
              onPress={resend}
              disabled={submitting}
              accessibilityRole="button"
              style={styles.centerLink}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.resendVerification}</Text>
            </Pressable>
          )}

          {(!isForgot || forgotStage === 'confirm') && !isVerify && (
            <TextField
              {...keyboard.password}
              outlined
              leading={<AuthIcon name="lock" />}
              trailing={<PasswordToggle buttonID="toggle-password" language={lang} visible={showPassword}
                disabled={submitting} onPress={togglePassword} />}
              testID="auth-password"
              editable={!submitting}
              label={isForgot ? t.newPasswordLabel : t.passwordLabel}
              placeholder={mode === 'login' ? t.loginPasswordPlaceholder : t.passwordPlaceholder}
              value={fields.password}
              onChangeText={(value) => changeField('password', value)}
              error={errors.password}
              language={lang}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
          )}
          {mode === 'login' && (
            <Pressable testID="forgot-password-link" disabled={submitting}
              onPress={() => switchMode('forgot')} accessibilityRole="button"
              style={[styles.forgotLink, rtl && styles.forgotLinkRtl]}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.forgotLink}</Text>
            </Pressable>
          )}

          {isRegister && (
            <TextField
              {...keyboard.confirm}
              outlined leading={<AuthIcon name="lock" />}
              testID="auth-confirm-password"
              editable={!submitting}
              label={t.confirmPasswordLabel}
              placeholder={t.confirmPasswordPlaceholder}
              value={fields.confirmPassword}
              onChangeText={(value) => changeField('confirmPassword', value)}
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
            variant="brand"
            testID="auth-submit"
            title={submitLabel}
            disabled={submitting}
            onPress={submit}
            language={lang}
          />

          {(isForgot || isVerify) && (
            <Pressable
              testID={isVerify ? 'verification-back-to-signin' : 'back-to-signin-link'}
              disabled={submitting}
              onPress={() => switchMode('login')}
              accessibilityRole="button"
              style={styles.centerLink}>
              <Text style={[textStyle('label', lang), styles.link]}>{t.backToSignIn}</Text>
            </Pressable>
          )}

          {onViewIntro && mode === 'login' && (
            <Pressable testID="view-intro" onPress={onViewIntro} accessibilityRole="button"
              disabled={submitting} style={[styles.introLink, rtl && styles.introRtl]}>
              <AuthIcon name="play" color={colors.brand} />
              <Text style={[textStyle('label', lang), styles.link]}>{WELCOME_TEXT[lang].replay}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.authSky },
  content: { flexGrow: 1, width: '100%', alignSelf: 'center', maxWidth: AUTH_MAX_WIDTH },
  card: {
    flexGrow: 1,
    marginTop: -24,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    backgroundColor: colors.card,
    gap: spacing.md,
  },
  forgotLink: { alignSelf: 'flex-end', minHeight: touch.parent, justifyContent: 'center', marginTop: -spacing.md, marginBottom: -spacing.sm },
  forgotLinkRtl: { alignSelf: 'flex-start' },
  forgotHeader: { gap: spacing.xs },
  forgotTitle: { color: colors.brandInk },
  subtitle: { color: colors.welcomeBody },
  centerLink: { alignSelf: 'center', minHeight: touch.parent, justifyContent: 'center' },
  link: { color: colors.brand, flexShrink: 1 },
  introLink: {
    minHeight: touch.parent, alignSelf: 'center', alignItems: 'center',
    flexDirection: 'row', gap: spacing.sm, justifyContent: 'center',
  },
  introRtl: { flexDirection: 'row-reverse' },
  infoBanner: {
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.authSurface,
  },
  infoText: { color: colors.success },
  banner: {
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.errorLight,
  },
  bannerText: { color: colors.error },
});
