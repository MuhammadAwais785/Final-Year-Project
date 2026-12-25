import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing, textStyle, touch } from '../theme';

const VARIANTS = {
  play: { box: { backgroundColor: colors.brand, minHeight: touch.child, borderRadius: radius.bubble }, text: { color: colors.onPrimary }, size: 'labelLg' },
  finish: { box: { backgroundColor: colors.welcomeMint, minHeight: touch.child, borderRadius: radius.bubble }, text: { color: colors.onMint }, size: 'labelLg' },
  brand: { box: { backgroundColor: colors.brand, minHeight: touch.field, borderRadius: radius.input }, text: { color: colors.onPrimary }, size: 'labelLg' },
  soft: { box: { backgroundColor: colors.portalSky, minHeight: touch.parent, borderRadius: radius.input }, text: { color: colors.brand }, size: 'label' },
  quiet: { box: { minHeight: touch.parent, borderRadius: radius.input }, text: { color: colors.brand }, size: 'label' },
  danger: { box: { backgroundColor: colors.error, minHeight: touch.field, borderRadius: radius.input }, text: { color: colors.onPrimary }, size: 'label' },
  primary: { box: { backgroundColor: colors.primary, minHeight: touch.field }, text: { color: colors.onPrimary }, size: 'labelLg' },
  secondary: { box: { backgroundColor: colors.surface, minHeight: 52 }, text: { color: colors.text }, size: 'label' },
  tertiary: { box: { backgroundColor: colors.field, minHeight: touch.parent }, text: { color: colors.textMuted }, size: 'labelSm' },
  calm: { box: { backgroundColor: colors.primarySoft, minHeight: touch.child, borderRadius: radius.pill }, text: { color: colors.onPrimarySoft }, size: 'labelLg' },
  mint: { box: { backgroundColor: colors.mint, minHeight: touch.child, borderRadius: radius.pill }, text: { color: colors.onMint }, size: 'labelLg' },
};

export default function ActionButton({ title, icon, leading, variant = 'primary', onPress, disabled = false, testID, language = 'en' }) {
  const v = VARIANTS[variant];
  return <Pressable
    testID={testID}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={title}
    accessibilityState={{ disabled }}
    style={({ pressed }) => [styles.box, v.box, leading && styles.row, leading && language === 'ur' && styles.flip, pressed && styles.pressed, disabled && styles.disabled]}>
    {leading}
    <Text style={[textStyle(v.size, language), v.text, styles.title]}>{icon ? `${icon}  ${title}` : title}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.input / 4 },
  row: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: 12, paddingVertical: spacing.xs },
  flip: { flexDirection: 'row-reverse' },
  title: { textAlign: 'center', flexShrink: 1 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
});
