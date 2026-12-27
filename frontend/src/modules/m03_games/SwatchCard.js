import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../../theme';

// An outline keeps white and pale shades visible on the white card.
export default function SwatchCard({ color, label, size = 144, shape = 'square', testID = 'swatch' }) {
  return <View accessible={!!label} accessibilityLabel={label} accessibilityRole={label ? 'image' : undefined}
    testID={testID} style={[styles.swatch, { backgroundColor: color, width: size, height: size },
      shape === 'circle' && { borderRadius: size / 2 },
      shape === 'leaf' && { borderTopLeftRadius: size / 2, borderBottomRightRadius: size / 2 }]} />;
}

const styles = StyleSheet.create({
  swatch: { borderRadius: radius.input, borderWidth: 2, borderColor: colors.textMuted },
});
