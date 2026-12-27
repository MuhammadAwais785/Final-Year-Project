import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle } from '../../theme';
import { GAME } from '../../utils/constants';
import { GAME_TEXT } from './gameText';

// A short upward arc with a soft landing. The first and last frames
// are identical so Reduce Motion and interrupted animations stay readable.
const Star = memo(function Star({ progress, side, size }) {
  const frame = (outputRange) => progress.interpolate({ inputRange: [0, 0.38, 0.78, 1], outputRange });
  const transform = [
    { translateX: frame([0, side * size * 0.19, side * size * 0.04, 0]) },
    { translateY: frame([0, -size * 0.44, 0, 0]) },
    { rotate: frame(['0deg', `${side * 16}deg`, `${-side * 3}deg`, '0deg']) },
    { scale: frame([1, 1.22, 0.96, 1]) },
  ];
  return <Animated.View style={{ transform }}>
    <StoryPicture name="star" size={size} />
  </Animated.View>;
});

export function RewardStars({ count, language, animate, large = false }) {
  // Never replay a celebration on returning from the background.
  const played = useRef(!animate);
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!animate || played.current) return undefined;
    played.current = true;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 620, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false,
    });
    animation.start();
    return () => {
      animation.stop();
      progress.setValue(1);
    };
  }, [animate, progress]);

  const label = GAME_TEXT[language].earned(count) +
    (count > GAME.STARS_CORRECT ? GAME_TEXT[language].streakBonus : '');
  return <View testID="reward-stars" accessible accessibilityLiveRegion="polite" accessibilityLabel={label}
    style={[styles.reward, !large && styles.inline, !large && language === 'ur' && styles.reverse]}>
    <View style={styles.stars}>
      {Array.from({ length: count }, (_, i) =>
        <Star key={i} size={large ? 90 : 40} side={Math.sign(i - (count - 1) / 2)} progress={progress} />)}
    </View>
    <Text style={[textStyle('labelLg', language), styles.label]}>{label}</Text>
  </View>;
}

export function RewardSaveNotice({ language }) {
  return <Text accessibilityLiveRegion="polite" style={[textStyle('labelSm', language), styles.notice]}>
    {language === 'ur'
      ? 'کچھ ستارے محفوظ نہیں ہو سکے۔ کسی بڑے سے فون میں خالی جگہ چیک کروائیں۔'
      : 'Some stars could not be saved. Ask a grown-up to check the phone’s storage.'}
  </Text>;
}

const styles = StyleSheet.create({
  reward: { alignItems: 'center', gap: spacing.sm, maxWidth: '100%' },
  inline: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingTop: spacing.md },
  reverse: { flexDirection: 'row-reverse' },
  stars: { flexDirection: 'row' },
  label: { color: colors.onStar, backgroundColor: colors.portalSun, borderRadius: radius.pill,
    paddingHorizontal: 14, paddingVertical: spacing.xs, overflow: 'hidden', textAlign: 'center', flexShrink: 1 },
  notice: { color: colors.welcomeBody, textAlign: 'center' },
});
