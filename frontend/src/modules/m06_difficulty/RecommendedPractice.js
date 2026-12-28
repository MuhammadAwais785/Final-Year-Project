import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle } from '../../theme';

export default function RecommendedPractice({ game, language, onPlay }) {
  if (!game) return null;
  const rtl = language === 'ur';
  const heading = rtl ? 'آپ کے لیے آج کی مشق' : 'Recommended for you';
  const name = game.title[language];
  return <Pressable testID="recommended-game" accessibilityRole="button"
    accessibilityLabel={[heading, name].join(rtl ? '، ' : ', ')} onPress={() => onPlay(game)}
    style={({ pressed }) => [styles.card, rtl && styles.flip, pressed && styles.pressed]}>
    <StoryPicture name={game.icon} size={58} />
    <View style={styles.copy}>
      <Text style={[textStyle('labelSm', language), styles.caption]}>{heading}</Text>
      <Text style={[textStyle('labelLg', language), styles.title]}>{name}</Text>
    </View>
    <ParentIcon name="chevron" rtl={rtl} size={22} color={colors.brand} background={colors.card} />
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.welcomeMint, borderRadius: radius.bubble, padding: spacing.md,
    flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  copy: { flex: 1, gap: spacing.xs },
  title: { color: colors.brandInk },
  caption: { color: colors.onMint },
  flip: { flexDirection: 'row-reverse' },
  pressed: { opacity: 0.8 },
});
