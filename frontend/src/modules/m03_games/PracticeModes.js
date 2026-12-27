import React from 'react';
import { StyleSheet, Text } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ChildPage, { Meadow } from '../../components/ChildPage';
import GameTile, { TONES } from '../../components/GameTile';
import { spacing, textStyle } from '../../theme';
import DoctorPrompt from '../m02_avatar/DoctorPrompt';
import { useDoctorLine } from '../m02_avatar/useDoctorVoice';

// A mode must be chosen before the game mounts its recorder or camera.
export default function PracticeModes({ language, text, modes, onSelect, voice, onDone, onExit }) {
  const { speaking, replay } = useDoctorLine(text.choose, language, { voice });
  return <ChildPage language={language} exitLabel={text.exit} onExit={onExit}>
    <Meadow style={styles.scene}>
      <DoctorPrompt variant="game" gesture="wave" message={text.choose} speaking={speaking}
        language={language} onReplay={replay} />
    </Meadow>
    {modes.map(({ id, testID, icon, tone, note, title, progress }) => (
      <GameTile key={id} horizontal testID={testID} title={title ?? text[id]} language={language}
        badgeLabel={progress ?? text[note]}
        badge={(note || progress) && <Text style={[textStyle('label', language), { color: TONES[tone].text }]}>
          {progress ?? text[note]}
        </Text>}
        icon={icon} tone={tone} onPress={() => onSelect(id)} />
    ))}
    <ActionButton variant="quiet" title={text.back} language={language} onPress={onDone} />
  </ChildPage>;
}

const styles = StyleSheet.create({
  scene: { padding: spacing.md },
});
