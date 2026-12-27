import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { colors, radius, spacing, touch } from '../../theme';
import { GAME } from '../../utils/constants';
import { colourItem } from './colourContent';
import SwatchCard from './SwatchCard';

// Match a round reference to one of the square samples. Keep every tile in
// place after a miss. With four options use two rows on a narrow phone.
export default function ColourChoices({ turn, misses, language, hintLabel, onChoose }) {
  const { width } = useWindowDimensions();
  const count = turn.choices.length;
  const available = Math.min(width, 576) - 2 * spacing.md;
  const columns = Math.max(1, Math.min(count, Math.floor((available + spacing.sm) / (touch.child + spacing.sm))));
  const across = count === 4 && columns === 3 ? 2 : columns;
  const side = Math.min(100, Math.floor((available - spacing.sm * (across - 1)) / across));
  const hint = misses.length >= GAME.HINT_AFTER_FAILS;
  return <View style={[styles.choices, language === 'ur' && styles.reverse]}>
    {turn.choices.map((id) => {
      const item = colourItem(id);
      const tried = misses.includes(id);
      const guide = hint && id === turn.target;
      return <Pressable key={id} testID={`match-${id}`} disabled={tried} onPress={() => onChoose(id)}
        accessibilityRole="button" accessibilityLabel={item[language].word} accessibilityLanguage={language}
        accessibilityHint={guide ? hintLabel : undefined} accessibilityState={{ disabled: tried }}
        style={({ pressed }) => [styles.tile, { width: side, height: side }, guide && styles.highlight,
          tried && styles.tried, pressed && styles.pressed]}>
        {!tried && <SwatchCard color={item.swatch} size={side - 20} testID={`sample-${id}`} />}
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  tile: { backgroundColor: colors.card, borderColor: colors.playLine, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center', borderRadius: radius.bubble },
  highlight: { borderColor: colors.childText, borderWidth: 5 },
  tried: { backgroundColor: colors.childBackground, borderStyle: 'dashed' },
  pressed: { transform: [{ scale: 0.96 }] },
});
