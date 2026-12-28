import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, spacing, textStyle } from '../../theme';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';
import { BREAK_TEXT } from './calmingBreakText';
import { SOUNDS } from './calmSounds';
import CalmBubbles from './CalmBubbles';
import SoundTile from './SoundTile';

export default function SoundsStep({ language, onDone, onBreathe, repeat, audio, voice }) {
  const text = BREAK_TEXT[language];
  const { speaking, replay } = useDoctorLine(text.soundsDoctor, language, { voice, soft: true });
  const rtl = language === 'ur';
  return <View style={styles.wrap}>
    <Text accessibilityRole="header" style={[textStyle('headlineMd', language), styles.title]}>{text.soundsTitle}</Text>
    <Text style={[textStyle('body', language), styles.hint]}>{text.soundsHint}</Text>
    <CalmBubbles language={language} />
    <View style={[styles.tiles, rtl && styles.reverse]}>
      {SOUNDS.map((s) => <SoundTile key={s.id} testID={`sound-${s.id}`} title={s[language]} icon={s.icon}
        language={language} selected={!audio.muted && audio.sound?.id === s.id} onPress={() => audio.choose(s)} />)}
    </View>
    <DoctorPrompt message={text.soundsDoctor} speaking={speaking} language={language} onReplay={replay} />
    <ActionButton testID="breathe-again" title={repeat ? text.more : text.letsBreathe} variant="finish"
      leading={<ParentIcon name="heart" color={colors.onMint} />} language={language} onPress={onBreathe} />
    <ActionButton testID="sounds-continue" title={audio.chosen ? text.next : text.skip} variant="calm"
      leading={<ParentIcon name="chevron" rtl={rtl} />} language={language} onPress={onDone} />
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, gap: spacing.md, justifyContent: 'center' },
  title: { color: colors.childText, textAlign: 'center' },
  hint: { color: colors.welcomeBody, textAlign: 'center' },
  tiles: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  reverse: { flexDirection: 'row-reverse' },
});
