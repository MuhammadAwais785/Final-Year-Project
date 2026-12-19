import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../../theme';

/** Three small dots, filled by how clearly the word was heard (0-3). Always has a spoken label. */
export default function ClarityMeter({ level, label, size = 10, testID }) {
  return <View testID={testID} accessible accessibilityLabel={label} style={styles.row}>
    {[1, 2, 3].map((n) => <View key={n} testID={n <= level ? 'dot-on' : 'dot-off'}
      style={[{ width: size, height: size, borderRadius: size / 2 }, n <= level ? styles.on : styles.off]} />)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  on: { backgroundColor: colors.success },
  off: { backgroundColor: colors.field, borderWidth: 1, borderColor: colors.border },
});
