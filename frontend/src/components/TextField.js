import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { colors, radius, spacing, textStyle, touch } from '../theme';
import { ErrorDot, FieldError, FieldLabel } from './FieldText';

/** Labelled text input with an optional error message (design: add_a_child). */
export default function TextField({
  label, error, language = 'en', style, outlined = false, leading, trailing,
  onFocus, onBlur, onFieldLayout, ...inputProps
}) {
  const rtl = language === 'ur';
  const [focused, setFocused] = useState(false);
  return <View style={style} onLayout={onFieldLayout}>
    {label && <FieldLabel language={language}>{label}</FieldLabel>}
    <View style={[styles.box, rtl && styles.boxRtl, outlined && styles.outlined,
      outlined && focused && styles.focused, outlined && error && styles.invalid,
      trailing && (rtl ? styles.tightLeft : styles.tightRight)]}>
      {leading}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={outlined ? colors.authHint : colors.textMuted}
        onFocus={outlined ? (event) => { setFocused(true); onFocus?.(event); } : onFocus}
        onBlur={outlined ? (event) => { setFocused(false); onBlur?.(event); } : onBlur}
        style={[textStyle('body', language), styles.input]}
        {...inputProps}
      />
      {trailing}
      {error && !outlined && <ErrorDot />}
    </View>
    <FieldError language={language}>{error}</FieldError>
  </View>;
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touch.field,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.field,
    borderRadius: radius.input,
  },
  boxRtl: { flexDirection: 'row-reverse' },
  outlined: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.authBorder, gap: 12 },
  focused: { borderColor: colors.brand, backgroundColor: colors.authFocus },
  invalid: { borderColor: colors.error },
  tightRight: { paddingRight: spacing.xs },
  tightLeft: { paddingLeft: spacing.xs },
  input: { flex: 1, color: colors.text, paddingVertical: 0 },
});
