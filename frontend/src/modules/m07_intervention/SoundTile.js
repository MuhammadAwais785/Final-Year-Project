import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle, touch } from '../../theme';

export default function SoundTile({ title, icon, selected, language = 'en', onPress, testID }) {
  return <Pressable testID={testID} onPress={onPress} accessibilityRole="button"
    accessibilityLabel={title} accessibilityState={{ selected }}
    style={({ pressed }) => [styles.tile, selected && styles.selected, pressed && styles.pressed]}>
    <StoryPicture name={icon} size={52} />
    <Text style={[textStyle('label', language), styles.title]}>{title}</Text>
    {selected && <View style={[styles.check, language === 'ur' ? styles.left : styles.right]}>
      <ParentIcon name="check" color={colors.card} size={14} />
    </View>}
  </Pressable>;
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: 82, alignItems: 'center', gap: spacing.xs, minHeight: touch.childMain,
    paddingHorizontal: spacing.xs, paddingVertical: spacing.md, borderRadius: radius.input,
    backgroundColor: colors.card, borderWidth: 2, borderColor: colors.playLine },
  selected: { backgroundColor: colors.welcomeSky, borderColor: colors.brand },
  pressed: { opacity: 0.8 },
  title: { color: colors.childText, textAlign: 'center' },
  check: { position: 'absolute', top: 5, width: 21, height: 21, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand },
  left: { left: 5 },
  right: { right: 5 },
});
