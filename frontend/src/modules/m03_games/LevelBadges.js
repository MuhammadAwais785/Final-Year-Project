import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import { TONES } from '../../components/GameTile';
import { colors, fonts, radius, spacing, typography } from '../../theme';
import { LEVELS } from '../../utils/constants';

/**
 * One small pill per difficulty level (FR-9): the current level is filled with the tile's tone,
 * unlocked ones are light, locked ones are grey with a lock. Display only: the child always plays
 * the current level (BR-14, BR-18). The pills are hidden from accessibility; the game tile speaks the level.
 */
export default function LevelBadges({ level, unlocked = [], language = 'en', tone = 'sky' }) {
  if (!LEVELS.includes(level)) return null;
  const open = Array.isArray(unlocked) ? unlocked : [];
  const filled = (TONES[tone] ?? TONES.sky).text;
  return <View
    importantForAccessibility="no-hide-descendants"
    accessibilityElementsHidden
    style={[styles.row, language === 'ur' && styles.rowRtl]}>
    {LEVELS.map((n) => {
      const current = n === level;
      const locked = !current && !open.includes(n);
      const pillStyle = current ? { backgroundColor: filled } : locked ? styles.locked : styles.open;
      const textColor = current ? styles.onCurrent : locked ? styles.onLocked : styles.onOpen;
      return <View key={n} testID={`level-${n}`} style={[styles.pill, pillStyle]}>
        <Text style={[styles.number, textColor]}>{n}</Text>
        {locked && <ParentIcon name="lock" size={11} color={colors.welcomeBody} />}
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  rowRtl: { flexDirection: 'row-reverse' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 24, minHeight: 24, paddingHorizontal: 5, borderRadius: radius.pill, justifyContent: 'center' },
  open: { backgroundColor: colors.card },
  locked: { backgroundColor: colors.exitBackground },
  number: { ...typography.en.labelSm, fontWeight: undefined, fontFamily: fonts.en[800] },
  onCurrent: { color: colors.card },
  onOpen: { color: colors.onSky },
  onLocked: { color: colors.textMuted },
});
