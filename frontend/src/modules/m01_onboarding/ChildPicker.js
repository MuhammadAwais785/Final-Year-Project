import React, { useEffect } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import GameTile from '../../components/GameTile';
import ScreenHeader from '../../components/ScreenHeader';
import { colors, spacing, textStyle } from '../../theme';
import { HOME_TEXT } from './homeText';

const TONES = ['sky', 'peach', 'mint'];
const LANGUAGE_NAME = { en: 'English', ur: 'اردو' };
const ARABIC_SCRIPT = /[\u0600-\u06FF]/;

/**
 * "Who is playing?" before Child Mode, when a family has more than one child (UC-2).
 * Shows only each child's name and game language: never stars or progress, so siblings are not compared (BR-19).
 */
export default function ChildPicker({ profiles, onPick, onBack, language = 'en' }) {
  const t = HOME_TEXT[language];
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

  return <SafeAreaView style={styles.screen}>
    <ScreenHeader title={t.whoPlays} onBack={onBack} language={language} />
    <ScrollView contentContainerStyle={styles.content}>
      {profiles.map((p, i) => {
        const game = p.language === 'ur' ? 'ur' : 'en';
        const script = ARABIC_SCRIPT.test(p.name) ? 'ur' : 'en'; // the name's font follows its own letters
        return <GameTile key={p._id} testID={`pick-${p._id}`} title={p.name} icon={'\u{1F9D2}'} tone={TONES[i % TONES.length]} language={script}
          badge={<Text style={[textStyle('label', game), styles.badge]}>{LANGUAGE_NAME[game]}</Text>} badgeLabel={LANGUAGE_NAME[game]}
          onPress={() => onPick(p)} />;
      })}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.md },
  badge: { color: colors.textMuted },
});
