import React from 'react';
import { StyleSheet, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { Meadow } from '../../components/ChildPage';
import ParentIcon from '../../components/ParentIcon';
import SpeechBubble from '../../components/SpeechBubble';
import { colors, spacing } from '../../theme';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';

/** The Doctor says one line and the child taps one button: used by the start and ready steps. */
export default function MessageStep({ message, buttonTitle, buttonTestID, language, variant, onPress, voice }) {
  const { speaking, replay } = useDoctorLine(message, language, { voice, soft: true }); // soft, spoken once (FR-5, BR-30); only used in the calming break
  return <View style={styles.wrap}>
    <SpeechBubble text={message} language={language} variant="childTitle" onReplay={replay} />
    <Meadow style={styles.scene}>
      <ChildDoctor size={182} speaking={speaking} language={language} />
    </Meadow>
    <View style={styles.action}>
      <ActionButton testID={buttonTestID} title={buttonTitle} variant={variant} language={language} onPress={onPress}
        leading={<ParentIcon name={variant === 'mint' ? 'play' : 'heart'} color={variant === 'mint' ? colors.onMint : colors.onSky} />} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  scene: { alignSelf: 'stretch', alignItems: 'center', padding: spacing.lg },
  action: { alignSelf: 'stretch' },
});
