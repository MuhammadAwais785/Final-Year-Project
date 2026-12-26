import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, spacing, textStyle, touch } from '../theme';
import BackButton from './BackButton';

/** Top bar for Parent Portal screens: back button, title and an optional right-side slot. */
export default function ScreenHeader({ title, onBack, right, language = 'en', portal = false }) {
  const rtl = language === 'ur';
  const { width, fontScale } = useWindowDimensions();
  const tight = portal && Boolean(right) && width / fontScale < 340;
  return <View style={[styles.bar, portal && styles.portal, rtl && styles.barRtl, tight && styles.wrap]}>
    {onBack && <BackButton onPress={onBack} language={language} />}
    {tight && right}
    <Text accessibilityRole="header" numberOfLines={portal ? undefined : 1}
      style={[textStyle('headlineSm', language), styles.title, portal && styles.portalTitle, tight && styles.fullTitle]}>{title}</Text>
    {!tight && right}
  </View>;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.field,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.parentBackground,
  },
  barRtl: { flexDirection: 'row-reverse' },
  portal: { backgroundColor: 'transparent', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  portalTitle: { color: colors.brandInk },
  wrap: { flexWrap: 'wrap', justifyContent: 'space-between' },
  fullTitle: { flexBasis: '100%', flexGrow: 0 },
  title: { flex: 1, color: colors.text },
});
