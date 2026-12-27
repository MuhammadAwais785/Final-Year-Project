import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing, textStyle, touch } from '../theme';
import ParentIcon from './ParentIcon';
import StoryPicture from './StoryPicture';

export const starLabel = (count, language) => language === 'ur'
  ? `${count} ${count === 1 ? 'ستارہ' : 'ستارے'}`
  : `${count} ${count === 1 ? 'star' : 'stars'}`;

/** One star and the child's star total. Western digits in both languages. */
export default function StarCounter({ count = 0, language = 'en', onOpenMap }) {
  const rtl = language === 'ur';
  const label = count == null ? (rtl ? 'ستارے دستیاب نہیں' : 'Stars unavailable') : starLabel(count, language);
  const map = rtl ? 'ستاروں کا نقشہ' : 'Star map';
  const content = <>
    <StoryPicture name="star" size={28} />
    <Text style={styles.count}>{count ?? '–'}</Text>
  </>;
  const style = [styles.chip, rtl && styles.rowRtl];
  if (!onOpenMap) return <View accessible accessibilityLabel={label} style={style}>{content}</View>;
  return <Pressable testID="open-star-map" accessibilityRole="button" onPress={onOpenMap}
    accessibilityLabel={`${map}${rtl ? '، ' : ', '}${label}`}
    style={({ pressed }) => [style, styles.button, pressed && styles.pressed]}>
    {content}
    <Text style={[textStyle('label', language), styles.map]}>{map}</Text>
    <ParentIcon name="chevron" size={16} rtl={rtl} color={colors.onStar} />
  </Pressable>;
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.starBorder,
    backgroundColor: colors.starBackground,
  },
  rowRtl: { flexDirection: 'row-reverse' },
  button: { minHeight: touch.child, maxWidth: '100%' },
  map: { color: colors.onStar, flexShrink: 1, textAlign: 'center' },
  pressed: { backgroundColor: colors.starBorder },
  count: { fontFamily: fonts.en[800], fontSize: 16, lineHeight: 22, color: colors.onStar },
});
