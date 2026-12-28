import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors, textStyle } from '../../theme';
import { LEVEL_TEXT } from './levelBadgesText';

export default function LevelResult({ progress, current, language }) {
  const t = LEVEL_TEXT[language];
  const { saving, failed, nextPlan } = progress;
  let message;
  if (failed) message = t.failed;
  else if (saving && current) message = t.saving;
  else if (nextPlan && current) {
    if (nextPlan.manualLevel) message = t.next(nextPlan.level);
    else if (!current.unlocked.includes(nextPlan.level)) message = t.unlocked(nextPlan.level);
    else if (nextPlan.level !== current.level) message = t.next(nextPlan.level);
    else if (nextPlan.lastEvaluation?.reason === 'mastered') message = t.mastered;
    else if (progress.tip) message = progress.tip;
    else if (nextPlan.mastered === nextPlan.total) message = t.streak;
    else message = t.progress(nextPlan.mastered, nextPlan.total);
  }
  return message ? <Text testID="level-result" accessibilityLiveRegion="polite"
    style={[textStyle('labelLg', language), styles.message]}>{message}</Text> : null;
}

const styles = StyleSheet.create({
  message: { color: colors.brandInk, textAlign: 'center' },
});
