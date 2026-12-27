import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import Waveform from '../../components/Waveform';
import { colors, radius, textStyle, touch } from '../../theme';

export default function ListenControl({ stage, label, language, onPress }) {
  const row = [styles.row, language === 'ur' && styles.reverse];
  if (stage) {
    const listening = stage === 'listening';
    const icon = listening ? 'mic' : stage === 'speaking' ? 'speaker' : 'time';
    return <View testID="listening" accessible accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityLiveRegion="polite" style={[row, styles.listening]}>
      <ParentIcon name={icon} size={26} />
      <Text style={[textStyle('labelLg', language), styles.label]}>{label}</Text>
      {listening && <Waveform active />}
    </View>;
  }
  return <Pressable testID="listen-button" accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [row, styles.button, pressed && styles.pressed]}>
    <ParentIcon name="mic" color={colors.card} size={30} />
    <Text style={[textStyle('labelLg', language), styles.label, styles.bright]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 12,
    minHeight: touch.childMain, borderRadius: radius.bubble },
  reverse: { flexDirection: 'row-reverse' },
  listening: { backgroundColor: colors.portalSky },
  button: { backgroundColor: colors.brand },
  pressed: { opacity: 0.82 },
  label: { flexShrink: 1, textAlign: 'center', color: colors.brandInk },
  bright: { color: colors.onPrimary },
});
