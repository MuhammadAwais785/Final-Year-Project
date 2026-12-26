import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, spacing, textStyle, touch } from '../../theme';
import { PIN_TEXT } from './pinText';

const ROWS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], [null, '0', 'delete']];

/**
 * Numbers-only PIN keypad with 72dp round keys (design: parent_gate_pin_verification).
 * Keys stay in the same place and use Western digits in Urdu too; only the Delete label changes.
 */
export default function PinKeypad({ onDigit, onDelete, disabled = false, language, compact = false }) {
  const lang = useScreenLanguage(language);
  const deleteLabel = PIN_TEXT[lang].delete;
  return <View style={[styles.pad, compact && styles.compact]}>
    {ROWS.map((row, r) => <View key={r} style={styles.row}>
      {row.map((key, k) => {
        if (key === null) return <View key={k} style={styles.key} />;
        const isDelete = key === 'delete';
        return <Pressable
          key={k}
          testID={`pin-key-${key}`}
          disabled={disabled}
          onPress={() => (isDelete ? onDelete() : onDigit(key))}
          accessibilityRole="button"
          accessibilityLabel={isDelete ? deleteLabel : key}
          accessibilityState={{ disabled }}
          style={({ pressed }) => [styles.key, !isDelete && styles.digitKey, pressed && styles.pressed, disabled && styles.disabled]}>
          {isDelete
            ? <>
                <ParentIcon name="backspace" size={26} />
                <Text maxFontSizeMultiplier={1.25} style={[textStyle('labelSm', lang), styles.deleteText]}>{deleteLabel}</Text>
              </>
            : <Text maxFontSizeMultiplier={1.6} style={[textStyle('headlineLg'), styles.digit]}>{key}</Text>}
        </Pressable>;
      })}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  pad: { width: '100%', maxWidth: 294, alignSelf: 'center', gap: spacing.md, direction: 'ltr' },
  compact: { gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  key: { width: touch.child, height: touch.child, borderRadius: touch.child / 2, alignItems: 'center', justifyContent: 'center' },
  digitKey: { backgroundColor: colors.pinKey },
  pressed: { backgroundColor: colors.pinPressed, transform: [{ scale: 0.95 }] },
  disabled: { opacity: 0.5 },
  digit: { color: colors.brandInk, includeFontPadding: false },
  deleteText: { color: colors.brand, textAlign: 'center' },
});
