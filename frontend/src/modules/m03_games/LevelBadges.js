import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import { TONES } from '../../components/GameTile';
import { colors, fonts, radius, spacing, textStyle, typography } from '../../theme';
import { LEVEL_TEXT, levelStates } from './levelBadgesText';

// The game tile launches the recommended level. A tap on a locked badge
// stops there and explains which level is available in the child's language.
export default function LevelBadges({ level, unlocked = [], language = 'en', tone = 'sky' }) {
  const [notice, setNotice] = useState(null);
  const states = levelStates(level, unlocked);
  if (!states.length) return null;
  const filled = (TONES[tone] ?? TONES.sky).text;
  const text = LEVEL_TEXT[language] ?? LEVEL_TEXT.en;
  const explain = (event, n) => {
    event?.stopPropagation?.();
    setNotice(n);
  };
  return <View style={styles.wrap}>
    <View style={[styles.row, language === 'ur' && styles.rowRtl]}>
      {states.map(({ n, current, locked }) => {
        const pillStyle = current ? { backgroundColor: filled } : locked ? styles.locked : styles.open;
        const textColor = current ? styles.onCurrent : locked ? styles.onLocked : styles.onOpen;
        const number = <Text style={[styles.number, textColor]}>{n}</Text>;
        return locked
          ? <Pressable key={n} testID={`level-${n}`} style={[styles.pill, pillStyle]} hitSlop={3}
              accessibilityRole="button" accessibilityLabel={text.locked(n)} accessibilityHint={text.keepPlaying(level)} onPress={(event) => explain(event, n)}>
              {number}<ParentIcon name="lock" size={12} color={colors.welcomeBody} />
            </Pressable>
          : <View key={n} testID={`level-${n}`} style={[styles.pill, pillStyle]}
              importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{number}</View>;
      })}
    </View>
    {states.some((item) => item.n === notice && item.locked) &&
      <Text testID="level-locked" accessibilityLiveRegion="polite"
        style={[textStyle('labelSm', language), styles.note, { color: filled }]}>{text.keepPlaying(level)}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xs, maxWidth: '100%' },
  note: { textAlign: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs },
  rowRtl: { flexDirection: 'row-reverse' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 28, minHeight: 32, paddingHorizontal: 5, borderRadius: radius.pill, justifyContent: 'center' },
  open: { backgroundColor: colors.card },
  locked: { backgroundColor: colors.exitBackground },
  number: { ...typography.en.labelSm, fontWeight: undefined, fontFamily: fonts.en[800] },
  onCurrent: { color: colors.card },
  onOpen: { color: colors.onSky },
  onLocked: { color: colors.textMuted },
});
