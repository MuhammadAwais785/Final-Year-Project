import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, BackHandler, Image, PanResponder, Pressable,
  ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AppLogo from '../../components/AppLogo';
import BackButton from '../../components/BackButton';
import { useLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { AUTH_TEXT } from './authText';
import { WELCOME_TEXT } from './welcomeText';

const scenes = [
  { image: require('../../assets/welcome/talk.png'), tint: colors.welcomeSky },
  { image: require('../../assets/welcome/play.png'), tint: colors.welcomeApricot },
  { image: require('../../assets/welcome/grow.png'), tint: colors.welcomeMint },
];

function NextArrow({ reverse }) {
  return (
    <View style={[styles.arrow, reverse && styles.reverseArrow]}>
      <View style={styles.shaft} />
      <View style={styles.tip} />
    </View>
  );
}

function usePageMotion(index) {
  const opacity = useRef(new Animated.Value(1)).current;
  const motionAllowed = useRef(false);
  useEffect(() => {
    const update = (reduce) => { motionAllowed.current = !reduce; };
    AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!motionAllowed.current) {
      opacity.setValue(1);
      return undefined;
    }
    opacity.setValue(0);
    const animation = Animated.timing(opacity, { toValue: 1, duration: 230, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [index, opacity]);
  return opacity;
}

export default function WelcomeScreen({ onFinish }) {
  const { language, setLanguage } = useLanguage();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const opacity = usePageMotion(index);
  const rtl = language === 'ur';
  const t = WELCOME_TEXT[language];
  const auth = AUTH_TEXT[language];
  const page = t.pages[index];
  const scene = scenes[index];
  const last = index === scenes.length - 1;
  const reverse = rtl && styles.rtl;
  const compact = height < 730 || width < 350;
  const showBack = index > 0;
  const logoOnly = showBack && (width < 350 || fontScale > 1.15);
  const nextLanguage = rtl ? 'en' : 'ur';
  const scroll = useRef(null);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (!index) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setIndex(index - 1);
      return true;
    });
    return () => sub.remove();
  }, [index]);

  const swipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => Math.abs(dx) > 14 && Math.abs(dx) > 1.5 * Math.abs(dy),
    onPanResponderRelease: (_, { dx }) => {
      if (Math.abs(dx) < 48) return;
      const step = (dx < 0) !== rtl ? 1 : -1;
      setIndex((current) => Math.min(scenes.length - 1, Math.max(0, current + step)));
    },
  }), [rtl]);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: scene.tint }]}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        bounces={false} testID="welcome-screen">
        <View style={[styles.header, reverse]}>
          {showBack && (
            <BackButton testID="welcome-back" language={language} label={t.back}
              onPress={() => setIndex(index - 1)} />
          )}
          <View style={[styles.wordmark, reverse]}>
            <AppLogo size={showBack ? 34 : 40} label={logoOnly ? auth.appName : undefined} />
            {!logoOnly && (
              <Text style={[textStyle(rtl ? 'headlineMd' : 'childTitle', language), styles.name,
                showBack && styles.smallName]}>
                {auth.appName}
              </Text>
            )}
          </View>
          <Pressable
            testID="welcome-language"
            onPress={() => setLanguage(nextLanguage)}
            accessibilityRole="button"
            accessibilityLabel={rtl ? 'Switch to English' : 'اردو میں دیکھیں'}
            style={({ pressed }) => [styles.language, pressed && styles.pressed]}>
            <Text style={[textStyle(rtl ? 'label' : 'body', nextLanguage), styles.languageText]}>
              {rtl ? 'English' : 'اردو'}
            </Text>
          </Pressable>
        </View>

        <View {...swipe.panHandlers} testID="welcome-art"
          style={[styles.stage, { minHeight: Math.min(width * 0.7, height * 0.32, 340) }]}>
          <View style={styles.halo} />
          <Animated.View style={[styles.art, { opacity }]}>
            <Image key={index} source={scene.image} accessible={false} resizeMode="contain"
              fadeDuration={0} style={styles.picture} />
          </Animated.View>
        </View>

        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
          <View style={[styles.panel, compact && styles.compactPanel]}>
            <View accessible accessibilityLabel={t.page(index + 1, scenes.length)}
              style={[styles.dots, reverse]} testID="welcome-progress">
              {scenes.map((item, i) => (
                <View key={item.tint} style={[styles.dot, i === index && styles.active]} />
              ))}
            </View>
            <Animated.View style={{ opacity }}>
              <Text accessibilityRole="header" accessibilityLiveRegion="polite" testID="welcome-title"
                style={[textStyle('display', language), styles.title, !rtl && styles.titleEn,
                  !rtl && compact && styles.compactTitle]}>
                {page.title}{'\n'}<Text style={styles.accent}>{page.accent}</Text>
              </Text>
              <Text style={[textStyle('body', language), styles.body, !rtl && styles.bodyEn]}>{page.body}</Text>
            </Animated.View>

            <View style={[styles.controls, compact && styles.compactControls]}>
              <Pressable testID={last ? 'welcome-register' : 'welcome-next'} accessibilityRole="button"
                onPress={() => last ? onFinish('register') : setIndex(index + 1)}
                style={({ pressed }) => [styles.primary, reverse, pressed && styles.pressed]}>
                <Text style={[textStyle('labelLg', language), styles.buttonLabel]}>
                  {last ? auth.modes.register : t.next}
                </Text>
                <NextArrow reverse={rtl} />
              </Pressable>
            </View>
            <Pressable testID={last ? 'welcome-login' : 'welcome-skip'} accessibilityRole="button"
              onPress={() => onFinish('login')}
              style={({ pressed }) => [styles.link, reverse, pressed && styles.pressed]}>
              {last && <Text style={[textStyle('label', language), styles.helper]}>{t.existing}</Text>}
              <Text style={[textStyle('label', language), styles.accent]}>{last ? auth.modes.login : t.skip}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center' },
  header: {
    width: '100%', maxWidth: 590, paddingHorizontal: spacing.screen, paddingVertical: spacing.sm,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm,
  },
  rtl: { flexDirection: 'row-reverse' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  name: { flexShrink: 1, color: colors.brandInk },
  smallName: { fontSize: 17 },
  language: {
    backgroundColor: colors.card, minHeight: touch.parent, minWidth: 68, paddingHorizontal: 12,
    borderRadius: radius.pill, justifyContent: 'center', alignItems: 'center',
  },
  languageText: { color: colors.brand, textAlign: 'center' },
  stage: { width: '100%', maxWidth: 540, flexGrow: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  halo: { width: '84%', aspectRatio: 1, position: 'absolute', borderRadius: radius.pill, backgroundColor: colors.card, opacity: 0.52 },
  art: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  picture: { width: '85%', height: '92%' },
  sheet: { width: '100%', backgroundColor: colors.card, borderTopLeftRadius: 38, borderTopRightRadius: 38, alignItems: 'center' },
  panel: { width: '100%', maxWidth: 520, paddingTop: 26, paddingHorizontal: 26 },
  compactPanel: { paddingTop: 18, paddingHorizontal: spacing.screen },
  dots: { flexDirection: 'row', gap: 7, alignSelf: 'center', marginBottom: spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.welcomeDot },
  active: { width: 26, backgroundColor: colors.brand },
  title: { textAlign: 'center', color: colors.brandInk },
  titleEn: { letterSpacing: -0.8 },
  compactTitle: { fontSize: 28, lineHeight: 35 },
  accent: { color: colors.brand },
  body: { color: colors.welcomeBody, textAlign: 'center', marginTop: 12 },
  bodyEn: { minHeight: 72 },
  controls: { marginTop: spacing.lg },
  compactControls: { marginTop: spacing.md },
  primary: {
    minHeight: touch.field, paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    backgroundColor: colors.brand, borderRadius: 20, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  buttonLabel: { color: colors.card, textAlign: 'center', flexShrink: 1 },
  arrow: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  reverseArrow: { transform: [{ rotate: '180deg' }] },
  shaft: { width: 17, height: 2.5, borderRadius: 2, backgroundColor: colors.card },
  tip: { position: 'absolute', right: 1, width: 11, height: 11, borderRightWidth: 2.5, borderTopWidth: 2.5,
    borderColor: colors.card, transform: [{ rotate: '45deg' }] },
  link: { minHeight: touch.parent, marginTop: 6, flexDirection: 'row', flexWrap: 'wrap',
    alignItems: 'center', justifyContent: 'center', columnGap: spacing.xs },
  helper: { color: colors.welcomeBody },
  pressed: { opacity: 0.68 },
});
