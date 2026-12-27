import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AVATAR } from '../../utils/constants';
import { colors, radius, spacing, textStyle } from '../../theme';
import DoctorCharacter from './DoctorCharacter';

export { DOCTOR_ASPECT } from './DoctorCharacter';

// Each child's cosmetic settings stay independent of motion (UC-6, BR-9).
export default function DoctorAvatar({
  size = 180, gesture, speaking = false, language = 'en', name, background, appearance, onArtworkError,
}) {
  const image = <DoctorCharacter size={size} gesture={gesture} speaking={speaking} language={language}
    appearance={appearance} onArtworkError={onArtworkError} label={name || (language === 'ur' ? 'ڈاکٹر' : 'Doctor')} />;
  const tone = background !== 'none' && AVATAR.BACKGROUNDS.includes(background) ? colors[background] : null;
  if (!name && !tone) return image;

  // A name may be in either script, so its font follows its own letters, not the screen language.
  const nameLanguage = ARABIC_SCRIPT.test(name || '') ? 'ur' : 'en';
  return <View style={styles.wrap}>
    {tone ? <View testID="avatar-backdrop" style={[styles.backdrop, { backgroundColor: tone }]}>{image}</View> : image}
    {!!name && <Text testID="avatar-name" style={[textStyle('headlineSm', nameLanguage), styles.name]}>{name}</Text>}
  </View>;
}

const ARABIC_SCRIPT = /[\u0600-\u06FF]/;
const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xs },
  backdrop: { padding: spacing.sm, borderRadius: radius.card, alignItems: 'center' },
  name: { color: colors.text, textAlign: 'center' },
});
