import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, textStyle } from '../../theme';
import ClarityMeter from './ClarityMeter';
import { GAME_TEXT } from './gameText';
import { isHallucination } from '../m04_speech_ai/transcript';

const ARABIC = /[\u0600-\u06FF]/;

/**
 * Small "I heard: apple" card with the clarity meter (task 19, shows the speech AI working).
 * The label and the heard word are separate Text nodes, so Urdu and English never mix in one run.
 * `heard` stays in the screen's own state for the current prompt only (BR-20).
 */
export default function HeardCard({ heard, level, language }) {
  if (isHallucination(heard)) return null; // never show noise or a made-up phrase (BR-22)
  const t = GAME_TEXT[language];
  const rtl = language === 'ur';
  const wordLang = ARABIC.test(heard) ? 'ur' : 'en'; // the recogniser may write Urdu in Latin letters
  return <View testID="heard-card" style={[styles.card, rtl && styles.rtl]}>
    <Text style={[textStyle('labelSm', language), styles.label]}>{t.heardLabel}</Text>
    <Text testID="heard-text" numberOfLines={1} style={[textStyle('label', wordLang), styles.word]}>{heard}</Text>
    <ClarityMeter testID="clarity-meter" level={level} label={t.clarityLabel(level)} />
  </View>;
}

const styles = StyleSheet.create({
  card: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.childChipBorder, maxWidth: '100%' },
  rtl: { flexDirection: 'row-reverse' },
  label: { color: colors.textMuted },
  word: { color: colors.childText, flexShrink: 1 },
});
