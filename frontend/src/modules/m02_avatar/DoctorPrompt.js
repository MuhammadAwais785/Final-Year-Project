import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import SpeechBubble, { isLongLine } from '../../components/SpeechBubble';
import { spacing } from '../../theme';
import ChildDoctor from './ChildDoctor';

const DOCTOR_HEIGHT = {
  standard: { inline: 100, compact: 82 },
  greeting: { inline: 124, compact: 124 },
  game: { inline: 168, compact: 144 },
};

// Keep the entire sentence readable above the doctor when the side column is too narrow.
export default function DoctorPrompt({ message, speaking, gesture, language, onReplay, hint = false, variant = 'standard', action }) {
  const { width, fontScale } = useWindowDimensions();
  const rtl = language === 'ur';
  const stacked = isLongLine(message) || width / fontScale < 320 || (hint && width / fontScale < 395);
  // Leave room for the optional backdrop inside the Doctor's 36% column.
  const compact = stacked || (variant === 'game' && width < 360);
  const height = DOCTOR_HEIGHT[variant];
  const prompt = <View style={[styles.row, rtl && styles.reverse, stacked && styles.stack]}>
    <View style={!stacked && styles.doctor}>
      <ChildDoctor size={compact ? height.compact : height.inline} gesture={gesture} speaking={speaking}
        language={language} showName={variant === 'greeting'} />
    </View>
    <View style={stacked ? styles.full : styles.bubble}>
      <SpeechBubble text={message} language={language} tail={stacked ? 'bottom' : 'side'}
        variant="labelLg" onReplay={onReplay} tone={hint ? 'hint' : 'default'} />
      {!stacked && action}
    </View>
  </View>;
  return <>{prompt}{stacked && action}</>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reverse: { flexDirection: 'row-reverse' },
  stack: { flexDirection: 'column-reverse' },
  doctor: { maxWidth: '36%', alignItems: 'center' },
  full: { alignSelf: 'stretch' },
  bubble: { flex: 1, gap: spacing.md },
});
