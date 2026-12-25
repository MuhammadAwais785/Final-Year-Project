import React from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppLogo from '../../components/AppLogo';
import BackButton from '../../components/BackButton';
import LanguageToggle from '../../components/LanguageToggle';
import { useLanguage } from '../../context/LanguageContext';
import { colors, spacing, textStyle } from '../../theme';
import { AUTH_TEXT } from './authText';

const illustration = require('../../assets/auth/reading.png');
export const AUTH_MAX_WIDTH = 560;

export default function AuthHeader({ mode, language, onBack, disabled }) {
  const { setLanguage } = useLanguage();
  const { width: screenWidth, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = Math.min(screenWidth - insets.left - insets.right, AUTH_MAX_WIDTH);
  const rtl = language === 'ur';
  const t = AUTH_TEXT[language];
  const login = mode === 'login';
  const showGreeting = login || mode === 'register';
  const compact = width < 350 || fontScale > 1;
  const smallHeading = compact || (width < 380 && fontScale >= 0.95);
  const stacked = width < 330 || fontScale > 1.15;
  const logoOnly = !login && compact;
  const row = rtl && styles.reverse;
  // Keep the figures at the bottom of their 3:2 canvas as large type expands the sky.
  const artHeight = width * 2 / 3;

  return (
    <View style={styles.header}>
      <View style={[styles.top, row, fontScale > 1.35 && styles.wrap]}>
        {!login && <BackButton testID="auth-back" language={language} onPress={onBack} disabled={disabled} />}
        <View style={[styles.brand, row]}>
          <AppLogo size={login ? 38 : 32} label={logoOnly ? t.appName : undefined} />
          {!logoOnly && (
            <Text style={[textStyle(rtl ? 'headlineMd' : 'childTitle', language), styles.name,
              (!login || compact) && styles.smallName]}>
              {t.appName}
            </Text>
          )}
        </View>
        <LanguageToggle compact language={language} onChange={setLanguage} />
      </View>

      <View style={[styles.scene, { minHeight: showGreeting ? artHeight : artHeight * 0.68 }]}>
        <Image
          testID="auth-illustration"
          source={illustration}
          accessible={false}
          resizeMode="cover"
          fadeDuration={0}
          style={[styles.landscape, { height: showGreeting ? artHeight : artHeight * 0.68 }, rtl && styles.mirror]}
        />
        {showGreeting && (
          <View testID="auth-greeting" style={[styles.greeting, rtl && styles.greetingRtl, stacked && styles.stacked,
            { paddingBottom: artHeight * (stacked ? 0.83 : 0.38) }]}>
            <Text accessibilityRole="header" style={[textStyle('display', language), styles.heading,
              !rtl && styles.headingEn, smallHeading && !rtl && styles.compactHeading]}>
              {login ? t.welcome : t.registerTitle}
              {login && t.welcomeAccent ? (
                <Text style={styles.accent}>{stacked ? ' ' : '\n'}{t.welcomeAccent}</Text>
              ) : null}
            </Text>
            <Text style={[textStyle('body', language), styles.subtitle, !rtl && styles.subtitleEn]}>
              {login ? t.subtitle : t.registerSubtitle}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: colors.authSky },
  top: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.screen, paddingVertical: spacing.sm, gap: spacing.sm, zIndex: 1,
  },
  brand: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexShrink: 1 },
  reverse: { flexDirection: 'row-reverse' },
  wrap: { flexWrap: 'wrap' },
  name: { color: colors.brandInk, flexShrink: 1 },
  smallName: { fontSize: 16 },
  scene: { marginTop: -14, justifyContent: 'flex-start', overflow: 'hidden' },
  landscape: { position: 'absolute', bottom: 0, width: '100%' },
  mirror: { transform: [{ scaleX: -1 }] },
  greeting: { width: '48%', paddingLeft: spacing.lg, paddingTop: 26, gap: spacing.sm },
  greetingRtl: { alignSelf: 'flex-end', paddingLeft: 0, paddingRight: spacing.md, paddingTop: 12 },
  stacked: { width: '100%', paddingHorizontal: spacing.screen },
  heading: { color: colors.brandInk },
  headingEn: { fontSize: 35, lineHeight: 41, letterSpacing: -1.2 },
  compactHeading: { fontSize: 29, lineHeight: 35 },
  accent: { color: colors.brand },
  subtitle: { color: colors.welcomeBody },
  subtitleEn: { fontSize: 15, lineHeight: 22 },
});
