import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import SpeechBubble, { isLongLine } from '../../components/SpeechBubble';
import { spacing } from '../../theme';
import ChildDoctor from './ChildDoctor';

// Keep the entire sentence readable above the doctor when the side column is too narrow.
export default function DoctorPrompt({ message, speaking, gesture, language, onReplay, hint = false, greeting = false }) {
  const { width, fontScale } = useWindowDimensions();
  const rtl = language === 'ur';
  const stacked = isLongLine(message) || width / fontScale < 320 || (hint && width / fontScale < 395);
  return <View style={[styles.row, rtl && styles.reverse, stacked && styles.stack]}>
    <View style={!stacked && styles.doctor}>
      <ChildDoctor size={greeting ? 124 : stacked ? 82 : 100} gesture={gesture} speaking={speaking}
        language={language} showName={greeting} />
    </View>
    <View style={stacked ? styles.full : styles.bubble}>
      <SpeechBubble text={message} language={language} tail={stacked ? 'bottom' : 'side'}
        variant="labelLg" onReplay={onReplay} tone={hint ? 'hint' : 'default'} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reverse: { flexDirection: 'row-reverse' },
  stack: { flexDirection: 'column-reverse' },
  doctor: { maxWidth: '36%', alignItems: 'center' },
  full: { alignSelf: 'stretch' },
  bubble: { flex: 1 },
});
