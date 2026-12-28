import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../components/ActionButton';
import { colors, spacing, textStyle } from '../theme';
import { recoverSavedGames } from '../modules/m03_games/roundRecovery';

export function StorageError({ retry }) {
  return <View style={styles.page}>
    <Text accessibilityRole="alert" style={textStyle('body', 'en')}>
      Cannot open protected storage. Unlock your phone or update the app and try again. Keep your app data.
    </Text>
    <Text style={textStyle('body', 'ur')}>محفوظ ریکارڈ نہیں کھل سکا۔ فون اَن لاک یا ایپ اپ ڈیٹ کر کے دوبارہ کوشش کریں۔ ایپ کا ڈیٹا نہ مٹائیں۔</Text>
    <ActionButton title="Retry  /  دوبارہ کوشش کریں" variant="brand" language="en" onPress={retry} />
  </View>;
}

export default function StorageGate({ children }) {
  const [state, setState] = useState('opening');
  useEffect(() => {
    if (state !== 'opening') return undefined;
    let active = true;
    recoverSavedGames().then(() => { if (active) setState('ready'); })
      .catch(() => { if (active) setState('failed'); });
    return () => { active = false; };
  }, [state]);
  if (state === 'ready') return children;
  if (state === 'failed') return <StorageError retry={() => setState('opening')} />;
  return <View style={styles.page}><ActivityIndicator color={colors.brand} /></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', padding: spacing.lg, gap: spacing.md, backgroundColor: colors.portalPage },
});
