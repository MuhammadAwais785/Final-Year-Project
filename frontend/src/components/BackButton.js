import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, spacing, touch } from '../theme';

export default function BackButton({ onPress, language = 'en', label, testID, disabled = false }) {
  const rtl = language === 'ur';
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label || (rtl ? 'واپس' : 'Back')}
      accessibilityState={{ disabled }}
      hitSlop={spacing.xs}
      style={[styles.target, disabled && styles.disabled]}>
      {({ pressed }) => (
        <View style={[styles.circle, pressed && styles.pressed, rtl && styles.mirrored]}>
          <View style={[styles.stroke, styles.upper]} />
          <View style={[styles.stroke, styles.lower]} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { width: touch.parent, height: touch.parent, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.backSurface },
  pressed: { backgroundColor: colors.backPressed },
  disabled: { opacity: 0.5 },
  mirrored: { transform: [{ scaleX: -1 }] },
  // Two rounded strokes keep the chevron independent of font size and script.
  stroke: { position: 'absolute', width: 14, height: 2.6, borderRadius: 2, backgroundColor: colors.backChevron },
  upper: { transform: [{ translateY: -4 }, { rotate: '-45deg' }] },
  lower: { transform: [{ translateY: 4 }, { rotate: '45deg' }] },
});
