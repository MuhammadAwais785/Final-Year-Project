import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ActionButton from '../../components/ActionButton';
import ScreenHeader from '../../components/ScreenHeader';
import TextField from '../../components/TextField';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import { PIN } from '../../utils/constants';
import { isPinComplete } from './pinLock';
import { isOffline } from './pinStore';
import { PIN_TEXT } from './pinText';

const RESET_PIN_TEXT = {
  en: {
    title: 'Reset Parent PIN',
    intro: 'You need an internet connection and your account password to set a new 4-digit PIN.',
    passwordLabel: 'Account password',
    passwordPlaceholder: 'Enter your login password',
    newPinLabel: 'New 4-digit PIN',
    newPinPlaceholder: 'Enter 4 digits',
    confirmPinLabel: 'Confirm new PIN',
    confirmPinPlaceholder: 'Re-enter 4-digit PIN',
    submit: 'Update PIN',
    submitting: 'Updating…',
    errors: {
      passwordRequired: 'Please enter your account password.',
      wrongPassword: 'Incorrect account password.',
      pinInvalid: `PIN must be ${PIN.LENGTH} digits.`,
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
    intro: 'نیا 4 ہندسوں کا پن بنانے کے لیے انٹرنیٹ کنکشن اور آپ کے اکاؤنٹ کا پاس ورڈ ضروری ہیں۔',
    passwordLabel: 'اکاؤنٹ پاس ورڈ',
    passwordPlaceholder: 'اپنا لاگ اِن پاس ورڈ درج کریں',
    newPinLabel: 'نیا 4 ہندسوں کا پن',
    newPinPlaceholder: '4 ہندسے درج کریں',
    confirmPinLabel: 'نئے پن کی تصدیق',
    confirmPinPlaceholder: 'وہی 4 ہندسے دوبارہ درج کریں',
    submit: 'پن تبدیل کریں',
    submitting: 'پن تبدیل ہو رہا ہے…',
    errors: {
      passwordRequired: 'براہ کرم اپنا اکاؤنٹ پاس ورڈ درج کریں۔',
      wrongPassword: 'اکاؤنٹ کا پاس ورڈ غلط ہے۔',
      pinInvalid: `پن ${PIN.LENGTH} ہندسوں کا ہونا چاہیے۔`,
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
  const [password, setPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);

  const clearError = (field) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (serverError) setServerError(null);
  };

  const submit = async () => {
    if (busyRef.current) return;
    const nextErrors = {};
    if (!password) nextErrors.password = 'passwordRequired';
    if (!isPinComplete(newPin)) nextErrors.newPin = 'pinInvalid';
    if (confirmPin !== newPin) nextErrors.confirmPin = 'pinMismatch';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setServerError(null);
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
      if (status === 401) setErrors({ password: 'wrongPassword' });
      else if (status === 429) setServerError('rateLimited');
      else if (status === 409) setServerError('changed');
      else setServerError(isOffline(error) ? 'network' : 'failed');
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={t.title} onBack={onBack} language={lang} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[textStyle('body', lang), styles.intro]}>{t.intro}</Text>
        <View style={styles.card}>
          <TextField
            testID="reset-password"
            label={t.passwordLabel}
            placeholder={t.passwordPlaceholder}
            value={password}
            onChangeText={(v) => { setPassword(v); clearError('password'); }}
            error={t.errors[errors.password]}
            editable={!saving}
            language={lang}
            secureTextEntry
            autoCapitalize="none"
          />
          <TextField
            testID="reset-new-pin"
            label={t.newPinLabel}
            placeholder={t.newPinPlaceholder}
            value={newPin}
            onChangeText={(v) => { setNewPin(v.replace(/\D/g, '').slice(0, PIN.LENGTH)); clearError('newPin'); }}
            error={t.errors[errors.newPin]}
            editable={!saving}
            language={lang}
            keyboardType="number-pad"
            maxLength={PIN.LENGTH}
            secureTextEntry
          />
          <TextField
            testID="reset-confirm-pin"
            label={t.confirmPinLabel}
            placeholder={t.confirmPinPlaceholder}
            value={confirmPin}
            onChangeText={(v) => { setConfirmPin(v.replace(/\D/g, '').slice(0, PIN.LENGTH)); clearError('confirmPin'); }}
            error={t.errors[errors.confirmPin]}
            editable={!saving}
            language={lang}
            keyboardType="number-pad"
            maxLength={PIN.LENGTH}
            secureTextEntry
          />

          {serverError && (
            <View testID="reset-error-banner" style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={[textStyle('label', lang), styles.bannerText]}>{t.apiErrors[serverError]}</Text>
            </View>
          )}

          <ActionButton
            testID="reset-pin-submit"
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
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.lg },
  intro: { color: colors.textMuted },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  banner: {
    padding: spacing.md,
    borderRadius: radius.input,
    backgroundColor: colors.errorLight,
  },
  bannerText: { color: colors.error },
});
