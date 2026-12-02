import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { AVATAR } from '../../utils/constants';
import { colors, radius, spacing, textStyle } from '../../theme';

const DOCTOR = require('../../assets/images/doctor.png');
export const DOCTOR_ASPECT = 489 / 819; // width / height of doctor.png (checked by a test)
const BOUNCE = 8; // dp

/**
 * The Doctor tutor (M-02, FR-4): the same character on every child screen.
 * `size` is his height in dp. While `speaking`, he bounces gently;
 * no movement when the phone's "reduce motion" is on.
 * Optional `background` (a theme tone: sky, peach or mint; 'none' or missing means no backdrop) puts him on a soft backdrop and `name` shows
 * under him (UC-6, BR-9). Without them he looks as before.
 */
export default function DoctorAvatar({ size = 180, speaking = false, language = 'en', name, background }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const offset = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub?.remove();
  }, []);

  useEffect(() => {
    if (!speaking || reduceMotion) {
      offset.setValue(0);
      return undefined;
    }
    const step = (toValue) => Animated.timing(offset, { toValue, duration: 350, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([step(-BOUNCE), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [speaking, reduceMotion, offset]);

  const image = <Animated.Image
    source={DOCTOR}
    resizeMode="contain"
    accessibilityRole="image"
    accessibilityLabel={name || (language === 'ur' ? 'ڈاکٹر' : 'Doctor')}
    style={[styles.image, { width: Math.round(size * DOCTOR_ASPECT), height: size, transform: [{ translateY: offset }] }]}
  />;
  const tone = background !== 'none' && AVATAR.BACKGROUNDS.includes(background) ? colors[background] : null;
  if (!name && !tone) return image;

  // A name may be in either script, so its font follows its own letters, not the screen language.
  const nameLanguage = ARABIC_SCRIPT.test(name || '') ? 'ur' : 'en';
  return <View style={styles.wrap}>
    {tone ? <View testID="avatar-backdrop" style={[styles.backdrop, { backgroundColor: tone }]}>{image}</View> : image}
    {!!name && <Text testID="avatar-name" style={[textStyle('headlineSm', nameLanguage), styles.name]}>{name}</Text>}
  </View>;
}

const ARABIC_SCRIPT = /[\u0600-\u06FF]/;
const styles = StyleSheet.create({
  image: { alignSelf: 'center' },
  wrap: { alignItems: 'center', gap: spacing.xs },
  backdrop: { padding: spacing.sm, borderRadius: radius.card, alignItems: 'center' },
  name: { color: colors.text, textAlign: 'center' },
});
