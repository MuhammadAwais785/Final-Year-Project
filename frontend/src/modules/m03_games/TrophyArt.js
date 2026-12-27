import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import StoryPicture from '../../components/StoryPicture';
import useMotionAllowed from '../../hooks/useMotionAllowed';
import { colors, radius, spacing, textStyle } from '../../theme';
import { stickerName, TROPHY_TEXT } from './trophyText';

export function Sticker({ id, size = 54 }) {
  return <View style={[styles.disc, { width: size, height: size, borderWidth: Math.max(2, size * 0.06) }]}>
    <StoryPicture name={id} size={Math.round(size * 0.78)} />
    <View style={styles.seal}><StoryPicture name="star" size={Math.round(size * 0.4)} /></View>
  </View>;
}

// A single gentle entrance. The resting frame is visible even with motion off.
export function RewardReveal({ children }) {
  const animate = useMotionAllowed();
  const played = useRef(false);
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!animate || played.current) return undefined;
    played.current = true;
    scale.setValue(0.92);
    const animation = Animated.timing(scale, { toValue: 1, duration: 420, useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => { animation.stop(); scale.setValue(1); };
  }, [animate, scale]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

export function CompletionAward({ sticker, language }) {
  if (!sticker) return null;
  const label = TROPHY_TEXT[language].earned(stickerName(sticker, language));
  return <RewardReveal>
    <View testID="completion-award" accessible accessibilityLiveRegion="polite" accessibilityLabel={label}
      style={[styles.award, language === 'ur' && styles.reverse]}>
      <Sticker id={sticker} size={64} />
      <Text style={[textStyle('labelLg', language), styles.label]}>{label}</Text>
    </View>
  </RewardReveal>;
}

const styles = StyleSheet.create({
  disc: { backgroundColor: colors.portalSun, borderColor: colors.card, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center' },
  seal: { position: 'absolute', bottom: -4, right: -5, borderRadius: radius.pill, backgroundColor: colors.card },
  award: { backgroundColor: colors.playGreen, borderRadius: radius.bubble, alignItems: 'center',
    flexDirection: 'row', justifyContent: 'center', padding: spacing.sm, gap: spacing.md },
  reverse: { flexDirection: 'row-reverse' },
  label: { color: colors.childText, textAlign: 'center', flexShrink: 1 },
});
