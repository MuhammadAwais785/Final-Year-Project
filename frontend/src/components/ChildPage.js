import React from 'react';
import { ImageBackground, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../theme';
import HoldToExitButton from './HoldToExitButton';

const meadow = require('../assets/child/meadow.png');

export function Meadow({ children, style }) {
  return <ImageBackground source={meadow} resizeMode="cover" fadeDuration={0} accessible={false}
    style={[styles.meadow, style]}>
    {children}
  </ImageBackground>;
}

// Child Mode keeps the deliberate hold gesture on every game and break screen.
export default function ChildPage({ children, language, exitLabel, onExit, calm = false }) {
  return <SafeAreaView style={[styles.screen, calm && styles.calm]}>
    <ScrollView contentContainerStyle={styles.content}>
      {children}
      <View style={styles.footer}>
        <HoldToExitButton label={exitLabel} language={language} onExit={onExit} />
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.childBackground },
  calm: { backgroundColor: colors.playCalm },
  content: { width: '100%', alignSelf: 'center', maxWidth: 576, flexGrow: 1, gap: spacing.md,
    paddingHorizontal: spacing.md, paddingTop: 12, paddingBottom: spacing.md },
  meadow: { backgroundColor: colors.welcomeSky, borderRadius: radius.bubble, overflow: 'hidden' },
  footer: { marginTop: 'auto' },
});
