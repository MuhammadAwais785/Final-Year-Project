import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, textStyle, touch } from '../theme';
import ParentIcon from './ParentIcon';
import StoryPicture from './StoryPicture';

export const TONES = {
  sky: { background: colors.playBlue, text: colors.onSky },
  peach: { background: colors.playHoney, text: colors.onPeach },
  mint: { background: colors.playGreen, text: colors.onMint },
  rose: { background: colors.playRose, text: colors.playBerry },
};

/** All of the artwork, title and level indicator are one tap target. */
export default function GameTile({ title, icon, tone = 'sky', onPress, language = 'en', badge, badgeLabel,
  testID, horizontal = false, titleLanguage = language, size = 90 }) {
  const rtl = language === 'ur';
  const { background, text } = TONES[tone];
  const label = badgeLabel ? `${title}${rtl ? '، ' : ', '}${badgeLabel}` : title;
  return <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
    style={({ pressed }) => [styles.tile, { backgroundColor: background },
      horizontal ? [styles.row, rtl && styles.reverse] : styles.grid, pressed && styles.pressed]}>
    <StoryPicture name={icon} size={horizontal ? 68 : size} />
    <View style={horizontal ? styles.body : styles.center}>
      <Text style={[textStyle('labelLg', titleLanguage), { color: text }, !horizontal && styles.title]}>{title}</Text>
      {badge}
    </View>
    <View style={[styles.arrow, !horizontal && (rtl ? styles.left : styles.right)]}>
      <ParentIcon name="chevron" size={17} color={text} rtl={rtl} />
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', minHeight: touch.childMain, borderRadius: radius.bubble, padding: 12 },
  grid: { flex: 1, justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm },
  row: { flexDirection: 'row', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  body: { flex: 1, gap: spacing.xs },
  center: { width: '100%', alignItems: 'center', gap: spacing.sm },
  title: { textAlign: 'center', fontSize: 16 },
  arrow: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  left: { position: 'absolute', left: 8, top: 8 },
  right: { position: 'absolute', right: 8, top: 8 },
});
