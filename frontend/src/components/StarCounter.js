import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing } from '../theme';
import StoryPicture from './StoryPicture';

/** One star and the child's star total. Western digits in both languages. */
export default function StarCounter({ count = 0, language = 'en' }) {
  return <View
    accessible
    accessibilityLabel={language === 'ur' ? `${count} ${count === 1 ? 'ستارہ' : 'ستارے'}` : `${count} ${count === 1 ? 'star' : 'stars'}`}
    style={[styles.chip, language === 'ur' && styles.rowRtl]}>
    <StoryPicture name="star" size={28} />
    <Text style={styles.count}>{count}</Text>
  </View>;
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.starBorder,
    backgroundColor: colors.starBackground,
  },
  rowRtl: { flexDirection: 'row-reverse' },
  count: { fontFamily: fonts.en[800], fontSize: 16, lineHeight: 22, color: colors.onStar },
});
