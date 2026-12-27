import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Meadow } from '../../components/ChildPage';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle } from '../../theme';
import { SCHEDULE_TEXT } from '../m01_onboarding/goalScheduleText';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';
import ClarityMeter from './ClarityMeter';
import LevelResult from './LevelResult';
import { CompletionAward } from './TrophyArt';
import MilestoneBadge from './MilestoneBadge';
import PlayActions from './PlayActions';
import { NAMING_TEXT } from './objectNamingText';
import { pickPraise } from './rewardText';

/**
 * End of a round (UI-4): praise, how many were named, stars earned, Play again / Done.
 * `words` ([{ word, level }], optional) is a small per-word clarity list for the grown-up (task 19); the word is in the child's language.
 */
export default function RoundSummary({ summary, words = [], language, text = NAMING_TEXT[language], milestone = false, sticker, savingReward, goalReached = false, levelPlan, progress, onPlayAgain, onDone, voice }) {
  const [praise] = useState(() => summary.stars > 0 ? pickPraise(language) : text.effort);
  const { speaking } = useDoctorLine(praise, language, { voice }); // the Doctor says the praise once (FR-5)
  return <View style={styles.wrap}>
    <Meadow style={[styles.scene, language === 'ur' && styles.rowRtl]}>
      <ChildDoctor size={134} gesture={summary.stars > 0 ? 'nod' : 'encourage'} speaking={speaking} language={language} />
      <View style={styles.praise}>
        <Text style={[textStyle('labelLg', language), styles.title]}>{praise}</Text>
        {summary.stars > 0 && <View accessible accessibilityLabel={text.earned(summary.stars)}
          style={[styles.chip, language === 'ur' && styles.rowRtl]}>
          <StoryPicture name="star" size={32} />
          <Text style={[textStyle('labelLg', language), styles.chipText]}>{text.earned(summary.stars)}</Text>
        </View>}
      </View>
    </Meadow>
    <CompletionAward sticker={sticker ?? progress?.sticker} language={language} />
    {milestone && <MilestoneBadge language={language} />}
    {goalReached && <Text accessibilityLiveRegion="polite" style={[textStyle('labelLg', language), styles.title]}>
      {SCHEDULE_TEXT[language].round}
    </Text>}
    <Text style={[textStyle('headlineMd', language), styles.title]}>{summary.correct === 0 ? text.tried(summary.practiced) : text.summary(summary.correct, summary.practiced)}</Text>
    {progress && <LevelResult progress={progress} current={levelPlan} language={language} />}
    <PlayActions text={text} language={language} saving={progress?.saving || savingReward} onPlayAgain={onPlayAgain} onDone={onDone} />
    {words.length > 0 && <View testID="word-list" style={styles.words}>
      <Text style={[textStyle('labelSm', language), styles.wordsTitle]}>{text.wordsTitle}</Text>
      {words.map((w, i) => <View key={`${w.word}-${i}`} testID="word-row" style={[styles.wordRow, language === 'ur' && styles.rowRtl]}>
        <View style={styles.wordText}>
          <Text style={[textStyle('label', language), styles.title]}>{w.word}</Text>
          {w.improved && text.improved && <Text style={[textStyle('labelSm', language), styles.title]}>{text.improved}</Text>}
        </View>
        <ClarityMeter level={w.level} label={text.clarityLabel(w.level)} />
      </View>)}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.md },
  scene: { alignSelf: 'stretch', padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 12 },
  praise: { flex: 1, alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.input, padding: 12, gap: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  chipText: { color: colors.onStar, flexShrink: 1 },
  title: { color: colors.childText, textAlign: 'center' },
  words: { alignSelf: 'stretch', gap: spacing.xs, padding: spacing.md, borderRadius: radius.bubble, borderColor: colors.playLine, borderWidth: 1, backgroundColor: colors.card },
  wordsTitle: { color: colors.textMuted, textAlign: 'center' },
  wordRow: { flexDirection: 'row', gap: 12, paddingVertical: spacing.xs, borderTopWidth: 1, borderTopColor: colors.playLine, alignItems: 'center', justifyContent: 'space-between' },
  rowRtl: { flexDirection: 'row-reverse' },
  wordText: { flexShrink: 1 },
});
