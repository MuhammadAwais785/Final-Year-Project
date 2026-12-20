import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { colors, radius, spacing, textStyle } from '../../theme';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';
import ClarityMeter from './ClarityMeter';
import MilestoneBadge from './MilestoneBadge';
import { NAMING_TEXT } from './objectNamingText';
import { pickPraise } from './rewardText';

/**
 * End of a round (UI-4): praise, how many were named, stars earned, Play again / Done.
 * `words` ([{ word, level }], optional) is a small per-word clarity list for the grown-up (task 19); the word is in the child's language.
 */
export default function RoundSummary({ summary, words = [], language, text = NAMING_TEXT[language], milestone = false, onPlayAgain, onDone, voice }) {
  const [praise] = useState(() => pickPraise(language)); // picked once so it does not change on re-render
  const { speaking } = useDoctorLine(praise, language, { voice }); // the Doctor says the praise once (FR-5)
  return <View style={styles.wrap}>
    <ChildDoctor size={170} speaking={speaking} language={language} />
    <Text
      accessibilityLabel={language === 'ur' ? `${summary.stars} ${summary.stars === 1 ? 'ستارہ' : 'ستارے'}` : `${summary.stars} stars`}
      style={styles.stars}>{'★'.repeat(Math.min(summary.stars, 12))}</Text>
    <View style={styles.chip}><Text style={[textStyle('label', language), styles.chipText]}>{praise}</Text></View>
    {milestone && <MilestoneBadge language={language} />}
    <Text style={[textStyle('headlineMd', language), styles.title]}>{summary.correct === 0 ? text.tried(summary.practiced) : text.summary(summary.correct, summary.practiced)}</Text>
    {words.length > 0 && <View testID="word-list" style={styles.words}>
      <Text style={[textStyle('labelSm', language), styles.wordsTitle]}>{text.wordsTitle}</Text>
      {words.map((w, i) => <View key={`${w.word}-${i}`} testID="word-row" style={[styles.wordRow, language === 'ur' && styles.rowRtl]}>
        <Text style={[textStyle('label', language), styles.wordText]}>{w.word}</Text>
        <ClarityMeter level={w.level} label={text.clarityLabel(w.level)} />
      </View>)}
    </View>}
    <View style={styles.actions}>
      <ActionButton testID="play-again" title={text.playAgain} icon="↻" onPress={onPlayAgain} />
      <ActionButton testID="done" title={text.done} variant="secondary" onPress={onDone} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.md },
  stars: { fontSize: 32, color: colors.star, textAlign: 'center' },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.mint },
  chipText: { color: colors.onMint },
  title: { color: colors.childText, textAlign: 'center' },
  words: { alignSelf: 'stretch', gap: spacing.xs, padding: spacing.md, borderRadius: radius.card, backgroundColor: colors.card },
  wordsTitle: { color: colors.textMuted, textAlign: 'center' },
  wordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowRtl: { flexDirection: 'row-reverse' },
  wordText: { color: colors.childText },
  actions: { alignSelf: 'stretch', gap: spacing.sm },
});
