import React from 'react';
import { StyleSheet, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, spacing } from '../../theme';

export default function PlayActions({ text, language, onPlayAgain, onDone, saving = false }) {
  return <View style={styles.actions}>
    {onPlayAgain && <ActionButton testID="play-again" disabled={saving} title={text.playAgain} language={language} variant="play"
      leading={<ParentIcon name="retry" color={colors.card} />} onPress={onPlayAgain} />}
    <ActionButton testID="done" title={text.done} language={language} variant="finish"
      leading={<ParentIcon name="check" color={colors.onMint} />} onPress={onDone} />
  </View>;
}

const styles = StyleSheet.create({
  actions: { alignSelf: 'stretch', gap: spacing.sm },
});
