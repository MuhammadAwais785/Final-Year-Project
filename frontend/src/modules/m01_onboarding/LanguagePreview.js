import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle } from '../../theme';
import doctorVoice from '../m02_avatar/doctorVoice';
import { useScreenInFront } from '../m02_avatar/useDoctorVoice';
import { CHILD_PROFILE_TEXT } from './childProfileText';

// The sample is fixed. The child's name and other personal data never go to TTS.
export default function LanguagePreview({ language, selected, disabled }) {
  const t = CHILD_PROFILE_TEXT[language];
  const sample = CHILD_PROFILE_TEXT[selected].sample;
  const inFront = useScreenInFront();
  const current = useRef(null);
  const [status, setStatus] = useState('idle');
  const playing = status === 'playing';

  useEffect(() => {
    const stop = () => {
      if (!current.current) return;
      current.current = null;
      doctorVoice.stopSpeaking();
    };
    setStatus('idle');
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      stop();
      setStatus('idle');
    });
    return () => { stop(); sub.remove(); };
  }, [inFront, selected, disabled]);

  const play = async () => {
    if (current.current || disabled || !inFront) return;
    const token = {};
    current.current = token;
    const isActive = () => current.current === token;
    setStatus('playing');
    const played = await doctorVoice.speakPrompt(sample, selected, { isActive });
    if (!isActive()) return;
    current.current = null;
    setStatus(played ? 'idle' : 'failed');
  };

  return <View style={styles.box}>
    <Text style={[textStyle('body', selected), styles.sample]}>{sample}</Text>
    <ActionButton testID="profile-language-preview" language={language} variant="quiet"
      title={playing ? t.playing : t.preview} leading={<ParentIcon name="speaker" size={20} />}
      disabled={playing || disabled} onPress={play} />
    {status === 'failed' && <Text accessibilityLiveRegion="polite"
      style={[textStyle('labelSm', language), styles.note]}>{t.noVoice}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.portalSky, padding: spacing.sm, borderRadius: radius.input },
  sample: { color: colors.brandInk, textAlign: 'center' },
  note: { color: colors.welcomeBody },
});
