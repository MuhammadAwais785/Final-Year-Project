import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, textStyle } from '../../theme';

export default function RoundProgress({ total, done, language = 'en' }) {
  const rtl = language === 'ur';
  return <View accessible accessibilityRole="progressbar"
    accessibilityLabel={rtl ? `${done} / ${total}` : `${done} of ${total}`}
    style={[styles.group, rtl && styles.reverse]}>
    <Text style={[textStyle('label'), styles.count]}>{done} / {total}</Text>
    <View style={[styles.track, rtl && styles.reverse]}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={[styles.step, i < done && styles.complete]} />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  group: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 270 },
  track: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  reverse: { flexDirection: 'row-reverse' },
  count: { color: colors.brandInk, fontVariant: ['tabular-nums'] },
  step: { height: 9, flex: 1, borderRadius: radius.pill, backgroundColor: colors.welcomeDot },
  complete: { backgroundColor: colors.chartTeal },
});
