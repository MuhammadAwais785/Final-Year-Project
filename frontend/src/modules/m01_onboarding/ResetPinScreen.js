import React, { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import ActionButton from '../../components/ActionButton';
import TextField from '../../components/TextField';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle } from '../../theme';
import { PIN } from '../../utils/constants';
import { AuthIcon, PasswordToggle } from './AuthControls';
import PinHeader from './PinHeader';
import { isPinComplete } from './pinLock';
import { isOffline } from './pinStore';
import { PIN_TEXT } from './pinText';

const RESET_PIN_TEXT = {
  en: {
    title: 'Reset Parent PIN',
    intro: 'Use your account password to set a new PIN.',
    connection: 'Internet connection required',
    passwordLabel: 'Account password',
    passwordPlaceholder: 'Enter your password',
    newPinLabel: 'New 4-digit PIN',
    newPinPlaceholder: 'Enter 4 digits',
    confirmPinLabel: 'Confirm new PIN',
    confirmPinPlaceholder: 'Enter the same PIN again',
    submit: 'Update PIN',
    submitting: 'Updating…',
    errors: {
      passwordRequired: 'Please enter your account password.',
      wrongPassword: 'Incorrect account password.',
      pinInvalid: `PIN must be ${PIN.LENGTH} digits.`,
      confirmRequired: 'Please re-enter your new PIN.',
      pinMismatch: 'PINs do not match.',
    },
    apiErrors: {
      rateLimited: 'Too many attempts. Please wait a few minutes and try again.',
      network: 'We couldn’t confirm the update. Reconnect to the internet and try again.',
      changed: 'Your account changed during the update. Go back and check your current PIN.',
      failed: 'We couldn’t update your PIN. Please try again in a moment.',
    },
  },
  ur: {
    title: 'والدین کا پن تبدیل کریں',
    intro: 'نیا پن بنانے کے لیے اپنے اکاؤنٹ کا پاس ورڈ درج کریں۔',
    connection: 'انٹرنیٹ کنکشن ضروری ہے',
    passwordLabel: 'اکاؤنٹ کا پاس ورڈ',
    passwordPlaceholder: 'اپنا پاس ورڈ درج کریں',
    newPinLabel: 'نیا 4 ہندسوں کا پن',
    newPinPlaceholder: '4 ہندسے درج کریں',
    confirmPinLabel: 'نئے پن کی تصدیق',
    confirmPinPlaceholder: 'وہی پن دوبارہ درج کریں',
    submit: 'پن تبدیل کریں',
    submitting: 'پن تبدیل ہو رہا ہے…',
    errors: {
      passwordRequired: 'براہ کرم اپنا اکاؤنٹ پاس ورڈ درج کریں۔',
      wrongPassword: 'اکاؤنٹ کا پاس ورڈ غلط ہے۔',
      pinInvalid: `پن ${PIN.LENGTH} ہندسوں کا ہونا چاہیے۔`,
      confirmRequired: 'اپنا نیا پن دوبارہ درج کریں۔',
      pinMismatch: 'دونوں پن ایک جیسے نہیں ہیں۔',
    },
    apiErrors: {
      rateLimited: 'بہت زیادہ کوششیں ہو گئیں۔ چند منٹ بعد دوبارہ کوشش کریں۔',
      network: 'پن کی تبدیلی کی تصدیق نہیں ہو سکی۔ انٹرنیٹ بحال ہونے پر دوبارہ کوشش کریں۔',
      changed: 'اکاؤنٹ میں تبدیلی ہوئی ہے۔ واپس جا کر اپنا موجودہ پن چیک کریں۔',
      failed: 'پن تبدیل نہیں ہو سکا۔ کچھ دیر بعد دوبارہ کوشش کریں۔',
    },
  },
};

/**
 * Forgot-PIN reset screen (UC-23, BR-34). Requires guardian password before overwriting PIN.
 */
export default function ResetPinScreen({ store, onBack, onResetSuccess, language: languageProp }) {
  const lang = useScreenLanguage(languageProp);
  const t = RESET_PIN_TEXT[lang];
  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rtl = lang === 'ur';
  const compact = height - insets.top - insets.bottom < (rtl ? 780 : 690) || fontScale > 1.1;
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const scroll = useRef(null);
  const nextPin = useRef(null);
  const confirmation = useRef(null);

  const clearError = (field) => {
    if (field === 'newPin' && errors.confirmPin === 'pinMismatch') {
      setErrors((prev) => ({ ...prev, newPin: undefined, confirmPin: undefined }));
    } else if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (serverError) setServerError(null);
  };

  const submit = async () => {
    if (busyRef.current) return;
    Keyboard.dismiss();
    setShowPassword(false);
    const nextErrors = {};
    if (!password) nextErrors.password = 'passwordRequired';
    if (!isPinComplete(newPin)) nextErrors.newPin = 'pinInvalid';
    if (!confirmPin) nextErrors.confirmPin = 'confirmRequired';
    else if (confirmPin !== newPin) nextErrors.confirmPin = 'pinMismatch';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setServerError(null);
      if (nextErrors.password) scroll.current?.scrollTo({ y: 0 });
      return;
    }

    busyRef.current = true;
    setSaving(true);
    setErrors({});
    setServerError(null);

    try {
      await store.resetWithPassword({ password, newPin });
      onResetSuccess?.();
    } catch (error) {
      const status = error?.response?.status;
      if (status === 401) {
        setErrors({ password: 'wrongPassword' });
        scroll.current?.scrollTo({ y: 0 });
      } else if (status === 429) setServerError('rateLimited');
      else if (status === 409) setServerError('changed');
      else setServerError(isOffline(error) ? 'network' : 'failed');
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>
        <PinHeader onBack={onBack} backID="reset-pin-back" language={lang} compact={compact} disabled={saving} />
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[textStyle('headlineLg', lang), styles.title]}>{t.title}</Text>
          <Text style={[textStyle('body', lang), styles.intro]}>{t.intro}</Text>
        </View>
        <View style={[styles.form, compact && styles.compact]}>
          <TextField
            testID="reset-password"
            outlined
            leading={<AuthIcon name="lock" />}
            trailing={<PasswordToggle buttonID="reset-toggle-password" language={lang} visible={showPassword}
              disabled={saving} onPress={() => setShowPassword((visible) => !visible)} />}
            label={t.passwordLabel}
            placeholder={t.passwordPlaceholder}
            value={password}
            onChangeText={(v) => { setPassword(v); clearError('password'); }}
            error={t.errors[errors.password]}
            editable={!saving}
            language={lang}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            returnKeyType="next"
            onSubmitEditing={() => nextPin.current?.focus()}
          />
          <TextField
            ref={nextPin}
            testID="reset-new-pin"
            outlined
            leading={<AuthIcon name="keypad" />}
            label={t.newPinLabel}
            placeholder={t.newPinPlaceholder}
            value={newPin}
            onChangeText={(v) => { setNewPin(v.replace(/\D/g, '').slice(0, PIN.LENGTH)); clearError('newPin'); }}
            error={t.errors[errors.newPin]}
            editable={!saving}
            language={lang}
            keyboardType="number-pad"
            maxLength={PIN.LENGTH}
            autoComplete="off"
            returnKeyType="next"
            onSubmitEditing={() => confirmation.current?.focus()}
            secureTextEntry
          />
          <TextField
            ref={confirmation}
            testID="reset-confirm-pin"
            outlined
            leading={<AuthIcon name="code" />}
            label={t.confirmPinLabel}
            placeholder={t.confirmPinPlaceholder}
            value={confirmPin}
            onChangeText={(v) => { setConfirmPin(v.replace(/\D/g, '').slice(0, PIN.LENGTH)); clearError('confirmPin'); }}
            error={t.errors[errors.confirmPin]}
            editable={!saving}
            language={lang}
            keyboardType="number-pad"
            maxLength={PIN.LENGTH}
            autoComplete="off"
            returnKeyType="done"
            onSubmitEditing={submit}
            secureTextEntry
          />

          {serverError ? (
            <View testID="reset-error-banner" style={styles.banner} onLayout={() => scroll.current?.scrollToEnd()}>
              <Text accessibilityLiveRegion="polite" style={[textStyle('label', lang), styles.bannerText]}>
                {t.apiErrors[serverError]}
              </Text>
            </View>
          ) : (
            <View style={[styles.connection, rtl && styles.reverse]}>
              <AuthIcon name="wifi" color={colors.brand} />
              <Text style={[textStyle('label', lang), styles.note]}>{t.connection}</Text>
            </View>
          )}

          <ActionButton
            testID="reset-pin-submit"
            variant="brand"
            title={saving ? t.submitting : serverError === 'network' ? PIN_TEXT[lang].retry : t.submit}
            disabled={saving}
            onPress={submit}
            language={lang}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  content: { flexGrow: 1, width: '100%', maxWidth: 460, alignSelf: 'center',
    paddingHorizontal: spacing.screen, paddingBottom: spacing.lg },
  heading: { gap: spacing.sm },
  title: { color: colors.brandInk, textAlign: 'center' },
  intro: { color: colors.welcomeBody, textAlign: 'center' },
  form: { marginTop: spacing.lg, gap: spacing.screen },
  compact: { marginTop: spacing.md, gap: 12 },
  connection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  note: { color: colors.welcomeBody, flexShrink: 1 },
  banner: { padding: spacing.md, borderRadius: radius.input, backgroundColor: colors.pinError },
  bannerText: { color: colors.error, textAlign: 'center' },
});
