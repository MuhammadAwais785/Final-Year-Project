import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle, touch } from '../../theme';

export default function SoundTile({ title, icon, selected, language = 'en', onPress, testID }) {
  return <Pressable testID={testID} onPress={onPress} accessibilityRole="button"
    accessibilityLabel={title} accessibilityState={{ selected }}
    style={({ pressed }) => [styles.tile, language === 'ur' && styles.rtl, selected && styles.selected, pressed && styles.pressed]}>
    <StoryPicture name={icon} size={64} />
    <Text style={[textStyle('labelLg', language), styles.title]}>{title}</Text>
    <View style={[styles.choice, selected && styles.checked]}>
      {selected && <ParentIcon name="check" color={colors.card} size={17} />}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.childMain, paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm, borderRadius: radius.bubble, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.playLine },
  rtl: { flexDirection: 'row-reverse' },
  selected: { backgroundColor: colors.welcomeSky, borderColor: colors.brand },
  pressed: { opacity: 0.8 },
  title: { flex: 1, color: colors.childText },
  choice: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.pinOutline,
    alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: colors.brand, borderColor: colors.brand },
});
