import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle } from '../../theme';
import { CONSENT_TEXT } from '../m01_onboarding/consentText';
import { LEVEL_TEXT } from './levelBadgesText';

const TEXT = {
  en: {
    microphone: 'The microphone isn’t working. Close any other app using it and try again.',
    engine: 'I couldn’t check your answer. Try again. If this keeps happening, ask a grown-up to reopen the app.',
  },
  ur: {
    microphone: 'مائیکروفون کام نہیں کر رہا۔ اگر کوئی اور ایپ اسے استعمال کر رہی ہے تو اسے بند کر کے دوبارہ کوشش کریں۔',
    engine: 'میں آپ کا جواب جانچ نہیں سکا۔ دوبارہ کوشش کریں۔ اگر پھر بھی مسئلہ ہو تو کسی بڑے سے ایپ دوبارہ کھلوائیں۔',
  },
};

// The same picture stays visible. Only permission problems need the parent route.
export default function SpeechRecovery({ reason, language, onRetry, onOpenParent, onBack }) {
  const consent = CONSENT_TEXT[language];
  const permission = reason === 'phoneBlocked' || reason === 'consentNeeded';
  const t = TEXT[language];
  const message = permission ? consent[reason] : reason === 'readFailed' ? consent.messages.readFailed
    : reason === 'microphone' ? t.microphone : t.engine;
  return <View testID="speech-recovery" style={styles.card}>
    <View style={styles.icon}><ParentIcon name="mic" size={30} color={colors.brand} /></View>
    <Text testID="speech-problem" accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[textStyle('labelLg', language), styles.message]}>{message}</Text>
    <ActionButton variant="play" testID="speech-retry" title={consent.retry} language={language} onPress={onRetry} />
    {permission && onOpenParent && <ActionButton variant="soft" testID="speech-parent" title={consent.portal}
      language={language} onPress={onOpenParent} leading={<ParentIcon name="lock" color={colors.brand} />} />}
    {onBack && <ActionButton variant="quiet" testID="speech-back" language={language}
      title={LEVEL_TEXT[language].back} onPress={onBack} />}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.bubble, padding: spacing.md, gap: spacing.md },
  icon: { alignSelf: 'center' },
  message: { color: colors.brandInk, textAlign: 'center' },
});
