import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadows, spacing, textStyle, touch } from '../theme';
import ParentIcon from './ParentIcon';

const TAIL = 14;
const LONG_TEXT = 32; // characters; longer lines need the bubble's full width

/** True when a line should be laid out as a paragraph: text on top, icons under it. */
export const isLongLine = (text) => (text?.length ?? 0) > LONG_TEXT;

/**
 * What the Doctor says, shown as a speech bubble (design: Child Mode and game screens).
 * tail: 'bottom' (Doctor below) or 'side' (Doctor beside; left in English, right in Urdu).
 * tone: 'default' (white card) or 'hint' (peach card with a lightbulb, for a game hint).
 * onReplay shows a speaker button so the child can hear the line again (UI-7).
 * A long line takes the full width with the icons below it, so Urdu words are not squeezed one per line or clipped.
 */
export default function SpeechBubble({ text, language = 'en', tail = 'bottom', variant = 'headlineSm', tone = 'default', onReplay }) {
  const rtl = language === 'ur';
  const hint = tone === 'hint';
  const tailStyle = tail === 'side' ? (rtl ? styles.tailRight : styles.tailLeft) : styles.tailBottom;
  const long = isLongLine(text);
  const icon = hint && <ParentIcon name="bulb" color={colors.portalGold} size={22} />;
  const replay = onReplay && <Pressable
      onPress={onReplay}
      hitSlop={(touch.child - touch.parent) / 2} // 72dp target for children, same look
      accessibilityRole="button"
      accessibilityLabel={rtl ? 'دوبارہ سنیں' : 'Hear it again'}
      style={styles.replay}>
      <ParentIcon name="speaker" size={24} />
    </Pressable>;
  return <View style={[styles.bubble, hint && styles.hintBubble, long ? styles.longBubble : rtl && styles.rowRtl]}>
    <View style={[styles.tail, tailStyle, hint && styles.hintTail]} />
    {!long && icon}
    <Text accessibilityLiveRegion="polite" style={[textStyle(long ? 'bodyLg' : variant, language), styles.text, long && styles.longText, hint && styles.hintText]}>{text}</Text>
    {long ? (icon || replay) && <View testID="bubble-icons" style={[styles.icons, rtl && styles.rowRtl]}>{icon}{replay}</View> : replay}
  </View>;
}

const styles = StyleSheet.create({
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radius.bubble,
    backgroundColor: colors.card,
    ...shadows.card,
  },
  rowRtl: { flexDirection: 'row-reverse' },
  longBubble: { flexDirection: 'column', alignItems: 'stretch', paddingHorizontal: spacing.md },
  longText: { flexShrink: 0 },
  icons: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  hintBubble: { backgroundColor: colors.playHoney },
  hintTail: { backgroundColor: colors.playHoney },
  text: { flexShrink: 1, color: colors.childText, textAlign: 'center' },
  hintText: { color: colors.onPeach },
  tail: { position: 'absolute', width: TAIL, height: TAIL, backgroundColor: colors.card, transform: [{ rotate: '45deg' }] },
  tailBottom: { bottom: -TAIL / 2, left: '50%', marginLeft: -TAIL / 2 },
  tailLeft: { left: -TAIL / 2, top: '50%', marginTop: -TAIL / 2 },
  tailRight: { right: -TAIL / 2, top: '50%', marginTop: -TAIL / 2 },
  replay: {
    width: touch.parent,
    height: touch.parent,
    borderRadius: touch.parent / 2,
    backgroundColor: colors.portalSky,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
