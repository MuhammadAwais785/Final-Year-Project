import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle } from '../../theme';
import { RewardStars } from './RewardStars';
import SwatchCard from './SwatchCard';

/** Keep target words and swatches on plain white so surrounding colours don't give hints. */
export default function PromptCard({ item, language, stars = 0, animate }) {
  const { width, height } = useWindowDimensions();
  const size = Math.round(Math.min(226, width * 0.56, height * 0.247));
  const word = item[language].word;
  const rtl = language === 'ur';
  const correct = stars > 0;
  return <View style={[styles.card, correct && styles.success]}>
    {item.swatch
      ? <SwatchCard color={item.swatch} size={Math.round(size * 0.9)} label={word} />
      : <StoryPicture testID="prompt-picture" name={item.icon} size={size} label={word} />}
    <View style={[styles.caption, rtl && styles.reverse]}>
      <Text style={[textStyle('display', language), styles.word]}>{word}</Text>
      {correct && <View testID="correct-tick" style={styles.tick}>
        <ParentIcon name="check" size={22} color={colors.card} />
      </View>}
    </View>
    {correct && <RewardStars count={stars} language={language} animate={animate} />}
  </View>;
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: 12, padding: spacing.md, borderRadius: radius.card,
    borderWidth: 2, borderColor: colors.playLine, backgroundColor: colors.card },
  success: { borderColor: colors.privacyIcon },
  caption: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  word: { color: colors.childText, flexShrink: 1, textAlign: 'center' },
  tick: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
});
