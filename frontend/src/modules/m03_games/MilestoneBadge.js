import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle } from '../../theme';
import { RewardReveal } from './TrophyArt';
import { MILESTONE_TEXT } from './rewardText';

/** Daily star badge (FR-8). One gentle reveal, with no flashing or looping (BR-30). */
export default function MilestoneBadge({ language = 'en' }) {
  const rtl = language === 'ur';
  return <RewardReveal><View testID="milestone-badge" accessible accessibilityLabel={MILESTONE_TEXT[language]} style={[styles.badge, rtl && styles.rowRtl]}>
    <StoryPicture name="trophy" size={36} />
    <Text style={[textStyle('label', language), styles.text, rtl && styles.textRtl]}>{MILESTONE_TEXT[language]}</Text>
  </View></RewardReveal>;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.starBorder,
    backgroundColor: colors.starBackground,
  },
  rowRtl: { flexDirection: 'row-reverse' },
  text: { color: colors.onStar, flexShrink: 1 },
  textRtl: { writingDirection: 'rtl', textAlign: 'right' },
});
