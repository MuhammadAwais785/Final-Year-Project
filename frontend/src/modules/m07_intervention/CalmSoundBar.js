import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import StoryPicture from '../../components/StoryPicture';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { BREAK_TEXT } from './calmingBreakText';

export default function CalmSoundBar({ audio, language, onChoose }) {
  const t = BREAK_TEXT[language];
  const rtl = language === 'ur';
  const label = audio.muted ? t.unmute : t.mute;
  const title = audio.sound?.[language] ?? t.soundsTitle;
  const notice = audio.status === 'fallback' ? t.tone : audio.status === 'unavailable' ? t.visualOnly : null;
  return <View style={styles.wrap}>
    <View style={[styles.row, rtl && styles.reverse]}>
      <Pressable testID="choose-sounds" accessibilityRole="button" disabled={!onChoose}
        accessibilityLabel={onChoose ? t.soundsTitle : title} onPress={onChoose}
        style={[styles.choice, rtl && styles.reverse]}>
        {!audio.sound || audio.status === 'loading' ? <ActivityIndicator color={colors.brand} /> :
          <StoryPicture name={audio.sound.icon} size={36} />}
        <Text style={[textStyle('label', language), styles.name]}>{title}</Text>
        {!!onChoose && <ParentIcon name="chevron" rtl={rtl} color={colors.brand} size={16} />}
      </Pressable>
      <Pressable testID="toggle-sounds" accessibilityLabel={label} accessibilityRole="button"
        onPress={audio.toggle} style={[styles.control, rtl && styles.reverse]}>
        <ParentIcon name={audio.muted ? 'speaker' : 'pause'} color={colors.brand} size={18} />
        <Text style={[textStyle('label', language), styles.action]}>{label}</Text>
      </Pressable>
    </View>
    {!!notice && <Text accessibilityLiveRegion="polite" style={[textStyle('labelSm', language), styles.notice]}>{notice}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.bubble,
    backgroundColor: colors.card, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  choice: { flex: 1, minHeight: touch.parent, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1, color: colors.brandInk },
  control: { maxWidth: '48%', minHeight: touch.parent, paddingHorizontal: spacing.md,
    alignItems: 'center', flexDirection: 'row', borderRadius: radius.pill, gap: spacing.xs, backgroundColor: colors.welcomeSky },
  action: { color: colors.brand, flexShrink: 1 },
  reverse: { flexDirection: 'row-reverse' },
  notice: { color: colors.welcomeBody, textAlign: 'center' },
});
