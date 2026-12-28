import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import useMotionAllowed from '../../hooks/useMotionAllowed';
import { colors } from '../../theme';
import { BREAK_TEXT } from './calmingBreakText';

const TINTS = [colors.welcomeSky, colors.welcomeMint, colors.primarySoft, colors.sky];

function Bubble({ tint, label, float, motion }) {
  const [small, setSmall] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!motion) return undefined;
    const change = Animated.timing(scale, {
      toValue: small ? 0.55 : 1, duration: 540, easing: Easing.inOut(Easing.sin), useNativeDriver: true,
    });
    change.start();
    return () => change.stop();
  }, [small, scale, motion]);

  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    onPress={() => setSmall((value) => !value)} style={styles.target}>
    <Animated.View style={[styles.bubble, { backgroundColor: tint,
      transform: motion ? [{ translateY: float }, { scale }] : [{ scale: small ? 0.65 : 1 }] }]}>
      <View style={styles.glint} />
    </Animated.View>
  </Pressable>;
}

// A gentle response to touch with no target, score or time pressure.
export default function CalmBubbles({ language }) {
  const motion = useMotionAllowed();
  const drift = useRef(new Animated.Value(-8)).current;
  const opposite = React.useMemo(() => Animated.multiply(drift, -1), [drift]);
  useEffect(() => {
    if (!motion) return undefined;
    const move = (toValue) => Animated.timing(drift, {
      toValue, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true,
    });
    const loop = Animated.loop(Animated.sequence([move(8), move(-8)]));
    loop.start();
    return () => loop.stop();
  }, [motion, drift]);

  return <View style={styles.row}>
    {TINTS.map((tint, index) => <Bubble key={index} label={BREAK_TEXT[language].bubble}
      tint={tint} float={index % 2 ? drift : opposite} motion={motion} />)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-evenly' },
  target: { flex: 1, maxWidth: 86, minHeight: 78, alignItems: 'center', justifyContent: 'center' },
  bubble: { width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: colors.card },
  glint: { width: 12, height: 7, borderRadius: 5, marginTop: 8, marginLeft: 10, backgroundColor: colors.card },
});
