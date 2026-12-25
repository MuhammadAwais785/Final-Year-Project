import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { PIN } from '../../utils/constants';
import { useScreenLanguage } from '../../context/LanguageContext';
import ActionButton from '../../components/ActionButton';
import BackButton from '../../components/BackButton';
import PinKeypad from './PinKeypad';
import { PIN_TEXT } from './pinText';
import { isOffline } from './pinStore';
import { initialLockState, isLocked, lockRemainingMs, registerFailure, registerSuccess, remainingAttempts } from './pinLock';

/**
 * Parent gate (UC-22, UC-23, BR-34). The first visit creates a PIN (enter + confirm);
 * later visits verify it. 5 wrong PINs in a row lock entry for a while, even after an app restart.
 * store: { hasPin, savePin, checkPin, loadLockState, saveLockState } (all async).
 */
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0));

function pinErrorKey(error, offline, fallback) {
  if (error?.response?.status === 429) return 'rateLimited';
  return isOffline(error) ? offline : fallback;
}

export default function PinScreen({ store, pinStatus, onUnlocked, onBack, onForgotPin, now = Date.now, language, verifyOnly = false, verifyHint, autoLocked = false }) {
  const lang = useScreenLanguage(language);
  const [mode, setMode] = useState('loading');
  const [retry, setRetry] = useState(0);
  const [entry, setEntry] = useState('');
  const [message, setMessage] = useState(null);
  const [lock, setLock] = useState(initialLockState);
  const [clock, setClock] = useState(0);
  const [checking, setChecking] = useState(false);
  const firstPin = useRef('');
  const busy = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    firstPin.current = '';
    setEntry('');
    setMessage(null);
    setMode('loading');
    const checkAccount = store.hasPin().catch((error) => {
      if (active) setMessage({ key: pinErrorKey(error, 'onlineRequired', 'checkFailed') });
      return null;
    });
    Promise.all([checkAccount, store.loadLockState()]).then(([exists, saved]) => {
      if (!active) return;
      if (exists === null || (verifyOnly && !exists)) {
        setMode('unavailable');
        return;
      }
      setLock(saved || initialLockState);
      setMode(exists ? 'verify' : 'create');
      setClock(now());
    }).catch(() => {
      if (!active) return;
      // If the local lock state is unreadable, keep the existing verification gate.
      setMode('verify');
      setClock(now());
    });
    return () => { active = false; };
  }, [store, now, retry, verifyOnly]);

  const locked = mode === 'verify' && isLocked(lock, clock);
  useEffect(() => {
    if (!locked) return undefined;
    const tick = setInterval(() => setClock(now()), 1000);
    return () => clearInterval(tick);
  }, [locked, now]);

  const submit = async (pin) => {
    busy.current = true;
    let attemptsLeft;
    try {
      if (mode === 'confirm' && pin !== firstPin.current) {
        firstPin.current = '';
        setMessage({ key: 'mismatch' });
        setMode('create');
        return;
      }
      if (mode !== 'create') {
        setChecking(true);
        await nextFrame(); // let the filled dots and "checking" paint before the hash blocks the JS thread
      }
      if (mode === 'create') {
        firstPin.current = pin;
        setMessage(null);
        setMode('confirm');
      } else if (mode === 'confirm') {
        await store.savePin(pin);
        await store.saveLockState(registerSuccess());
        if (mounted.current) onUnlocked?.('created');
      } else if (await store.checkPin(pin, (remaining) => { attemptsLeft = remaining; })) {
        const next = registerSuccess();
        await store.saveLockState(next);
        setLock(next);
        if (mounted.current) onUnlocked?.();
      } else {
        const at = now();
        // A server lock (429) is saved by the store; reload it so it is not overwritten by the in-memory state.
        const current = (await store.loadLockState().catch(() => null)) || lock;
        const next = registerFailure(current, at);
        // Another device may already have used some of the account's attempts.
        if (!isLocked(next, at) && Number.isInteger(attemptsLeft) && attemptsLeft > 0 && attemptsLeft < remainingAttempts(next)) {
          next.failedAttempts = PIN.MAX_ATTEMPTS - attemptsLeft;
        }
        await store.saveLockState(next);
        setLock(next);
        setClock(at);
        setMessage(isLocked(next, at) ? null : { key: 'wrong', n: remainingAttempts(next) });
      }
    } catch (error) {
      if (!mounted.current) return;
      if (mode === 'confirm' && isOffline(error)) {
        firstPin.current = '';
        setMessage({ key: 'interrupted' });
        setMode('unavailable');
      } else {
        const fallback = mode === 'verify' ? 'verifyFailed' : 'saveFailed';
        setMessage({ key: pinErrorKey(error, 'network', fallback) });
      }
    } finally {
      busy.current = false;
      if (!mounted.current) return;
      setChecking(false);
      setEntry('');
    }
  };

  const pressDigit = (digit) => {
    if (busy.current || locked || entry.length >= PIN.LENGTH) return;
    if (message) setMessage(null);
    const next = entry + digit;
    setEntry(next);
    if (next.length === PIN.LENGTH) submit(next);
  };

  // Messages are stored as keys so they re-render in the current language.
  const shown = checking ? null : locked ? { key: 'locked', n: Math.ceil(lockRemainingMs(lock, clock) / 60000) } : message;
  const t = PIN_TEXT[lang];
  const hint = mode === 'create' ? t.createHint : mode === 'confirm' ? t.confirmHint :
    pinStatus === 'changed' ? t.changed : autoLocked ? t.autoLocked : verifyHint || t.subtitle;
  const connectionIssue = message?.key === 'onlineRequired' || message?.key === 'interrupted';

  const messageText = shown && (typeof t[shown.key] === 'function' ? t[shown.key](shown.n) : t[shown.key]);

  return (
    <PinLayout language={lang} onBack={onBack} mode={mode} hint={hint} message={messageText}
      connectionIssue={connectionIssue} onRetry={() => setRetry((n) => n + 1)}
      count={entry.length} checking={checking} locked={locked}
      onDigit={pressDigit} onDelete={() => setEntry((e) => e.slice(0, -1))} onForgotPin={onForgotPin} />
  );
}

const badge = require('../../assets/auth/pin-lock.png');

// Keep the actual PIN out of the layout, including its accessibility labels.
function PinLayout({
  language, onBack, mode, hint, message, connectionIssue, onRetry, count, checking,
  locked, onDigit, onDelete, onForgotPin,
}) {
  const t = PIN_TEXT[language];
  const { height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rtl = language === 'ur';
  const compact = height - insets.top - insets.bottom < (rtl ? 760 : 680) || fontScale > 1.1;
  const feedback = checking ? (mode === 'confirm' ? t.saving : t.checking) : hint;
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.top, compact && styles.shortTop]}>
          {onBack && (
            <View style={[styles.back, rtl && styles.backRtl]}>
              <BackButton testID="pin-back" onPress={onBack} language={language} label={t.back} />
            </View>
          )}
          <Image testID="pin-badge" source={badge} accessible={false} fadeDuration={0}
            style={[styles.badge, compact && styles.smallBadge]} />
        </View>
        {mode === 'loading' ? (
          <View style={styles.notice}>
            <ActivityIndicator color={colors.brand} />
            <Text accessibilityLiveRegion="polite" style={[textStyle('body', language), styles.subtitle]}>{t.loading}</Text>
          </View>
        ) : mode === 'unavailable' ? (
          <View testID="pin-setup-notice" style={styles.notice}>
            <Text accessibilityRole="header" style={[textStyle('headlineMd', language), styles.title]}>
              {connectionIssue ? t.connect : t.unavailable}
            </Text>
            <Text accessibilityLiveRegion="polite" style={[textStyle('body', language), styles.subtitle]}>
              {message || t.checkFailed}
            </Text>
            <ActionButton testID="pin-setup-retry" variant="brand" language={language} title={t.retry} onPress={onRetry} />
          </View>
        ) : (
          <>
            <Text accessibilityRole="header" style={[textStyle('headlineLg', language), styles.title]}>{t[mode]}</Text>
            <View style={[styles.feedback, rtl && styles.feedbackUrdu]}>
              {message ? (
                <Text testID="pin-message" accessibilityLiveRegion="polite"
                  style={[textStyle('label', language), styles.error]}>⚠ {message}</Text>
              ) : (
                <Text testID="pin-instructions" accessibilityLiveRegion="polite"
                  style={[textStyle('body', language), styles.subtitle]}>{feedback}</Text>
              )}
            </View>
            <View testID="pin-progress" style={[styles.dots, compact && styles.tightDots]}
              accessible accessibilityLabel={t.digitsEntered(count, PIN.LENGTH)}>
              {Array.from({ length: PIN.LENGTH }, (_, i) => (
                <View key={i} testID="pin-dot" style={[styles.dot, i < count && styles.filled, !!message && styles.invalid]} />
              ))}
            </View>
            <PinKeypad onDigit={onDigit} onDelete={onDelete} disabled={locked || checking} language={language} compact={compact} />
            {mode === 'verify' && onForgotPin && (
              <Pressable testID="pin-forgot" accessibilityRole="link" onPress={onForgotPin} disabled={checking}
                accessibilityState={{ disabled: checking }}
                style={({ pressed }) => [styles.forgot, compact && styles.tightLink, (pressed || checking) && styles.dim]}>
                <Text style={[textStyle('label', language), styles.link, !rtl && styles.linkEn]}>{t.forgot}</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.card },
  content: { flexGrow: 1, width: '100%', maxWidth: 460, alignSelf: 'center',
    paddingHorizontal: spacing.screen, paddingBottom: spacing.md },
  top: { alignItems: 'center', paddingTop: spacing.lg, paddingBottom: 12 },
  shortTop: { paddingVertical: spacing.sm },
  back: { position: 'absolute', top: spacing.sm, left: -spacing.xs, zIndex: 1 },
  backRtl: { left: 'auto', right: -spacing.xs },
  badge: { width: 100, height: 100 },
  smallBadge: { width: 76, height: 76 },
  notice: { gap: spacing.md, paddingVertical: spacing.lg },
  title: { color: colors.brandInk, textAlign: 'center' },
  feedback: { minHeight: 48, justifyContent: 'center', marginTop: spacing.xs },
  feedbackUrdu: { minHeight: 68 },
  subtitle: { color: colors.welcomeBody, textAlign: 'center' },
  error: { color: colors.error, backgroundColor: colors.pinError, borderRadius: radius.input, overflow: 'hidden',
    textAlign: 'center', paddingVertical: spacing.sm, paddingHorizontal: 12 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg,
    paddingTop: spacing.md, paddingBottom: spacing.xl },
  tightDots: { paddingTop: spacing.sm, paddingBottom: spacing.screen },
  dot: { width: 17, height: 17, borderRadius: 9, borderWidth: 2, borderColor: colors.pinOutline },
  filled: { backgroundColor: colors.brand, borderColor: colors.brand },
  invalid: { borderColor: colors.error },
  forgot: { alignSelf: 'center', justifyContent: 'center', minHeight: touch.parent,
    paddingHorizontal: spacing.md, marginTop: spacing.screen },
  tightLink: { marginTop: spacing.sm },
  link: { color: colors.brand, textAlign: 'center' },
  linkEn: { fontSize: 16, lineHeight: 22 },
  dim: { opacity: 0.6 },
});
