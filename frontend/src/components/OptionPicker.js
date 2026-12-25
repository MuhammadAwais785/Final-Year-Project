import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, textStyle, touch } from '../theme';
import { FieldError, FieldLabel } from './FieldText';

/**
 * Single choice from a few options, shown as equal-width chips in one row (design: add_a_child).
 * options: [{ label, value, language? }]; an option's own language sets its font (e.g. "اردو").
 * In Urdu the chips run right to left.
 * wrap: chips wrap into rows of two (for long labels on narrow phones) instead of one row; words never break.
 */
export default function OptionPicker({ label, options, value, onChange, error, language = 'en', style, wrap = false, disabled = false }) {
  const many = options.length > 4;
  return <View style={style} accessibilityRole="radiogroup" accessibilityLabel={label}>
    {label && <FieldLabel language={language}>{label}</FieldLabel>}
    <View style={[styles.row, (wrap || many) && styles.rowWrap, language === 'ur' && styles.rowRtl]}>
      {options.map((option) => {
        const selected = option.value === value;
        return <Pressable
          key={String(option.value)}
          testID={`option-${option.value}`}
          accessibilityRole="radio"
          accessibilityLabel={option.label}
          disabled={disabled}
          accessibilityState={disabled ? { selected, disabled } : { selected }}
          onPress={() => onChange(option.value)}
          android_ripple={{ color: colors.pinPressed }}
          style={[styles.chip, wrap ? styles.chipWrap : many ? styles.narrow : styles.chipEqual,
            language === 'ur' && styles.rowRtl,
            selected && styles.chipSelected, disabled && styles.dim]}>
          {option.swatch && <View style={[styles.swatch, { backgroundColor: option.swatch }]} />}
          <Text style={[textStyle('labelLg', option.language || language), styles.chipText, selected && styles.chipTextSelected]}>
            {option.label}
          </Text>
        </Pressable>;
      })}
    </View>
    <FieldError language={language}>{error}</FieldError>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  rowWrap: { flexWrap: 'wrap' },
  rowRtl: { flexDirection: 'row-reverse' },
  chipEqual: { flex: 1 },
  narrow: { flexBasis: touch.parent, flexGrow: 1 },
  chip: {
    minHeight: touch.parent,
    paddingHorizontal: spacing.xs,
    flexDirection: 'row',
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.portalLine,
    borderRadius: radius.input,
    backgroundColor: colors.portalPage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.65 },
  swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: colors.card },
  // 45% basis plus the gap fits exactly two per row; flexGrow fills the rest.
  chipWrap: { flexBasis: '45%', minWidth: 112, flexGrow: 1 },
  chipSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.brandInk, flexShrink: 1, textAlign: 'center' },
  chipTextSelected: { color: colors.onPrimary },
});
