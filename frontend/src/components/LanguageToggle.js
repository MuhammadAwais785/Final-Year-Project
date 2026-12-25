import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, textStyle, touch } from '../theme';
import { LANGUAGES } from '../utils/constants';

const OPTIONS = [
  { value: LANGUAGES.ENGLISH, label: 'EN' },
  { value: LANGUAGES.URDU, label: 'اردو' },
];

/** EN | اردو chip for the parent's app language (UI-8, BR-3; designs: parent_portal_home_urdu). */
export default function LanguageToggle({ language, onChange, style, compact = false }) {
  return <View style={[styles.chip, compact && styles.compact, style]} accessibilityRole="radiogroup" accessibilityLabel="Language / زبان">
    {OPTIONS.map((o) => {
      const selected = o.value === language;
      return <Pressable
        key={o.value}
        testID={`lang-${o.value}`}
        onPress={() => onChange?.(o.value)}
        accessibilityRole="radio"
        accessibilityLabel={o.value === LANGUAGES.URDU ? 'اردو' : 'English'}
        accessibilityState={{ selected }}
        hitSlop={compact ? { top: spacing.xs, bottom: spacing.xs } : undefined}
        style={[styles.option, compact && styles.compactOption, selected && styles.selected, compact && selected && styles.active]}>
        <Text style={[textStyle('labelSm', o.value), selected ? styles.onSelected : styles.muted]}>{o.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', padding: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.toggle },
  // Each option is at least the parent touch size (BR-2 / UI-3).
  option: { minWidth: touch.parent, minHeight: touch.parent, paddingHorizontal: spacing.sm, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.primary },
  compact: { backgroundColor: colors.card },
  compactOption: { minHeight: touch.parent - 2 * spacing.xs, paddingHorizontal: spacing.xs },
  active: { backgroundColor: colors.brand },
  onSelected: { color: colors.onPrimary },
  muted: { color: colors.textMuted },
});
