import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AppLogo from '../../components/AppLogo';
import LanguageToggle from '../../components/LanguageToggle';
import ParentIcon from '../../components/ParentIcon';
import { useAuth } from '../../context/AuthContext';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useLanguage, useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import ChildPicker from './ChildPicker';
import { HOME_TEXT } from './homeText';

const childArt = require('../../assets/home/child.png');
const parentArt = require('../../assets/home/parent.png');
const MAX_WIDTH = 504;

function ModeCard({ parent = false, language, artWidth, stacked, onPress, disabled = false }) {
  const rtl = language === 'ur';
  const t = HOME_TEXT[language];
  const title = parent ? t.parentPortal : t.childMode;
  const description = parent ? t.parentDescription : disabled ? t.needChild : t.childDescription;
  const action = parent ? t.open : t.start;
  const height = artWidth * 2 / 3;
  const id = parent ? 'parent-portal' : 'child-mode';

  return (
    <Pressable
      testID={id}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${action}`}
      accessibilityHint={description}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card, parent ? styles.parent : styles.child, { minHeight: height },
        pressed && styles.pressed,
      ]}>
      <Image
        testID={`${id}-art`}
        source={parent ? parentArt : childArt}
        accessible={false}
        fadeDuration={0}
        resizeMethod="resize"
        resizeMode="contain"
        style={[styles.art, { height }, rtl && styles.mirror, disabled && styles.dim]}
      />
      <View style={[
        styles.copy, rtl && styles.copyRtl,
        stacked && styles.wide, stacked && { paddingBottom: height * 0.92 },
      ]}>
        <Text style={[textStyle('headlineMd', language), styles.title, !rtl && styles.modeTitle]}>{title}</Text>
        <Text style={[textStyle('body', language), styles.description, !rtl && styles.descriptionEn]}>
          {description}
        </Text>
        {!disabled && (
          <View style={[styles.action, parent ? styles.open : styles.start, rtl && styles.reverse]}>
            <ParentIcon name={parent ? 'lock' : 'play'} color={colors.onPrimary} size={20} />
            <Text style={[textStyle('labelLg', language), styles.actionText]}>{action}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

/**
 * Home (UI-1, design: app_home_mode_selection): two clearly separated entry points,
 * Child Mode and the PIN-protected Parent Portal. Child Mode needs a child profile first.
 * A family with more than one child is asked who is playing; a single child goes straight in.
 * `language` (else the shared parent language) picks English or Urdu, one language at a time (UI-8).
 */
export default function HomeScreen({ onChildMode, onParentPortal, childModeAvailable = true, language, onLanguageChange }) {
  const lang = useScreenLanguage(language);
  const { setLanguage } = useLanguage();
  const t = HOME_TEXT[lang];
  const profiles = useAuth()?.profiles ?? [];
  const setChild = useChildProfile()?.setChild;
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const frameWidth = Math.min(width - insets.left - insets.right, MAX_WIDTH);
  const artWidth = frameWidth - 2 * spacing.screen;
  const rtl = lang === 'ur';
  const stacked = artWidth / fontScale < 272;
  const compact = frameWidth / fontScale < 358;
  const short = height - insets.top - insets.bottom < 660;

  if (picking) {
    const pick = (profile) => { setChild?.(profile); setPicking(false); onChildMode?.(); };
    return <ChildPicker profiles={profiles} onPick={pick} onBack={closePicker} language={lang} />;
  }
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.top, rtl && styles.reverse, stacked && styles.wrap]}>
          <View style={[styles.brand, rtl && styles.reverse]}>
            <AppLogo size={38} />
            <Text style={[textStyle(rtl ? 'headlineMd' : 'childTitle', lang), styles.title, compact && styles.compactBrand]}>
              {t.appName}
            </Text>
          </View>
          <LanguageToggle compact language={lang} onChange={onLanguageChange || setLanguage} />
        </View>
        <View style={[styles.choices, short && styles.short]}>
          <Text accessibilityRole="header" style={[textStyle('display', lang), styles.title, !rtl && styles.question]}>
            {t.heading}
          </Text>
          <ModeCard
            language={lang}
            artWidth={artWidth}
            stacked={stacked}
            disabled={!childModeAvailable}
            onPress={profiles.length > 1 ? () => setPicking(true) : onChildMode}
          />
          <ModeCard parent language={lang} artWidth={artWidth} stacked={stacked} onPress={onParentPortal} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.homePaper },
  content: { width: '100%', maxWidth: MAX_WIDTH, flexGrow: 1, alignSelf: 'center', paddingHorizontal: spacing.screen,
    paddingTop: 12, paddingBottom: spacing.lg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  brand: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: spacing.sm },
  wrap: { flexWrap: 'wrap' },
  compactBrand: { fontSize: 16 },
  title: { color: colors.brandInk, flexShrink: 1 },
  choices: { paddingTop: spacing.xl, gap: spacing.screen },
  short: { paddingTop: spacing.md, gap: spacing.md },
  question: { fontSize: 30, lineHeight: 39, letterSpacing: -0.9, marginBottom: spacing.xs },
  card: { overflow: 'hidden', borderRadius: radius.bubble, justifyContent: 'center' },
  child: { backgroundColor: colors.homeApricot },
  parent: { backgroundColor: colors.homeAqua },
  art: { position: 'absolute', bottom: 0, width: '100%' },
  mirror: { transform: [{ scaleX: -1 }] },
  dim: { opacity: 0.55 },
  copy: { width: '49%', paddingLeft: spacing.screen, paddingVertical: spacing.lg, gap: spacing.sm },
  copyRtl: { alignSelf: 'flex-end', paddingLeft: 0, paddingRight: 12, gap: spacing.xs },
  wide: { width: '100%', paddingHorizontal: spacing.screen },
  modeTitle: { fontSize: 22, lineHeight: 29, letterSpacing: -0.55 },
  description: { color: colors.brandInk },
  descriptionEn: { fontSize: 15, lineHeight: 22 },
  action: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', minHeight: touch.parent, minWidth: 106, borderRadius: radius.pill,
    marginTop: spacing.sm, paddingHorizontal: spacing.md, gap: spacing.sm },
  start: { backgroundColor: colors.homeClay },
  open: { backgroundColor: colors.brand },
  reverse: { flexDirection: 'row-reverse' },
  actionText: { flexShrink: 1, color: colors.onPrimary },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
});
