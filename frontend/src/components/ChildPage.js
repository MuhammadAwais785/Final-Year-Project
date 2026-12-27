import React from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing } from '../theme';
import HoldToExitButton from './HoldToExitButton';

const meadow = require('../assets/child/meadow.png');

export function Meadow({ children, style }) {
  return <View style={[styles.meadow, style]}>
    <Image source={meadow} resizeMode="cover" fadeDuration={0} accessible={false}
      accessibilityIgnoresInvertColors pointerEvents="none" style={styles.artwork} />
    {children}
  </View>;
}

// Child Mode keeps the deliberate hold gesture on every game and break screen.
export default function ChildPage({ children, header, language, exitLabel, onExit, calm = false }) {
  return <SafeAreaView style={[styles.screen, calm && styles.calm]}>
    {header && <View style={styles.header}>{header}</View>}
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
  header: { width: '100%', alignSelf: 'center', maxWidth: 576, paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  content: { width: '100%', alignSelf: 'center', maxWidth: 576, flexGrow: 1, gap: spacing.md,
    paddingHorizontal: spacing.md, paddingTop: 12, paddingBottom: spacing.md },
  meadow: { backgroundColor: colors.welcomeSky, borderRadius: radius.bubble, overflow: 'hidden' },
  artwork: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  footer: { marginTop: 'auto' },
});
