import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import useMotionAllowed from '../../hooks/useMotionAllowed';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import { colors, shadows, textStyle } from '../../theme';

const SIZE = 200;
const SMALL = 0.85;
const BIG = 1.4;

/**
 * Soft circle that grows while breathing in and shrinks while breathing out (FR-20, BR-30).
 * The Doctor stays still in the middle. The words remain outside the animation.
 * No microphone is used.
 */
export default function BreathingCircle({ phase, durationMs, label, language = 'en', speaking }) {
  const motion = useMotionAllowed();
  const scale = useRef(new Animated.Value(SMALL)).current;
  const inner = React.useMemo(() => Animated.multiply(scale, 0.8), [scale]);

  useEffect(() => {
    if (!motion) {
      scale.setValue(1);
      return undefined;
    }
    const move = Animated.timing(scale, {
      toValue: phase === 'in' ? BIG : SMALL,
      duration: durationMs,
      easing: Easing.inOut(Easing.sin),
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [phase, durationMs, scale, motion]);

  return <View style={styles.cue}>
    <View style={styles.wrap}>
      <Animated.View style={[styles.ring, { transform: [{ scale }] }]} />
      <Animated.View style={[styles.inner, { transform: [{ scale: inner }] }]} />
      <ChildDoctor language={language} size={128} speaking={speaking} />
    </View>
    <Text accessibilityLiveRegion="polite" style={[textStyle('headlineSm', language), styles.label]}>{label}</Text>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { width: SIZE * BIG, height: SIZE * BIG, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.sky, opacity: 0.56 },
  inner: { position: 'absolute', width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: colors.card, ...shadows.card },
  cue: { alignItems: 'center', gap: 12 },
  label: { color: colors.brandInk, textAlign: 'center' },
});
