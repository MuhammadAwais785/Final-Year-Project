import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle } from '../../theme';
import useVoicePreview from '../m02_avatar/useVoicePreview';
import { CHILD_PROFILE_TEXT } from './childProfileText';

// The sample is fixed. The child's name and other personal data never go to TTS.
export default function LanguagePreview({ language, selected, disabled }) {
  const t = CHILD_PROFILE_TEXT[language];
  const sample = CHILD_PROFILE_TEXT[selected].sample;
  const { play, playing, failed } = useVoicePreview(sample, selected, { disabled });

  return <View style={styles.box}>
    <Text style={[textStyle('body', selected), styles.sample]}>{sample}</Text>
    <ActionButton testID="profile-language-preview" language={language} variant="quiet"
      title={playing ? t.playing : t.preview} leading={<ParentIcon name="speaker" size={20} />}
      disabled={playing || disabled} onPress={play} />
    {failed && <Text accessibilityLiveRegion="polite"
      style={[textStyle('labelSm', language), styles.note]}>{t.noVoice}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.portalSky, padding: spacing.sm, borderRadius: radius.input },
  sample: { color: colors.brandInk, textAlign: 'center' },
  note: { color: colors.welcomeBody },
});
