import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import ChildDoctor from './ChildDoctor';
import BreathingStep from '../m07_intervention/BreathingStep';

const TEXT = {
  en: {
    on: 'Camera on', off: 'Camera off', stop: 'Turn off', stopLabel: 'Turn off camera for this game',
    checking: 'Checking camera…', starting: 'Starting camera…',
    parentOff: 'Enable in Parent Portal → Consent & permissions.',
    phoneOff: 'Ask a parent to allow camera access in phone settings.',
    gameOff: 'Off for this game. Reopen the game to use it again.',
    updateNeeded: 'Update the app to use the camera.',
    unavailable: 'Camera unavailable. You can keep playing.',
    unreliable: 'Head turns are unclear. You can keep playing.',
    historyError: 'Some camera totals could not be saved. You can keep playing.',
    rest: 'Take a moment. We can play when you’re ready.', resume: 'Continue playing',
    pause: 'Pause game', breathe: 'Take a breathing break', change: 'Try another game',
  },
  ur: {
    on: 'کیمرہ چل رہا ہے', off: 'کیمرہ بند ہے', stop: 'بند کریں', stopLabel: 'اس کھیل کے لیے کیمرہ بند کریں',
    checking: 'کیمرے کی اجازت دیکھی جا رہی ہے…', starting: 'کیمرہ شروع ہو رہا ہے…',
    parentOff: 'والدین کے پورٹل میں اجازت نامہ اور پرائیویسی سے کیمرہ آن کریں۔',
    phoneOff: 'والدین سے کہیں کہ فون کی سیٹنگز میں کیمرے کی اجازت دیں۔',
    gameOff: 'اس کھیل کے لیے بند ہے۔ کیمرہ استعمال کرنے کے لیے کھیل دوبارہ کھولیں۔',
    updateNeeded: 'کیمرہ استعمال کرنے کے لیے ایپ اپ ڈیٹ کریں۔',
    unavailable: 'کیمرہ دستیاب نہیں۔ آپ کھیل جاری رکھ سکتے ہیں۔',
    unreliable: 'سر کا رخ واضح نہیں ہے۔ آپ کھیل جاری رکھ سکتے ہیں۔',
    historyError: 'کیمرے کا کچھ خلاصہ محفوظ نہیں ہوا۔ آپ کھیل جاری رکھ سکتے ہیں۔',
    pause: 'کھیل روکیں', breathe: 'آرام سے سانس لیں', change: 'دوسرا کھیل چنیں',
    rest: 'تھوڑا آرام کر لو۔ جب تیار ہو تو پھر کھیلیں گے۔', resume: 'کھیل جاری رکھیں',
  },
};

// A child or guardian may turn the camera off for this game. Only parent
// settings can grant permission. This control cannot enable capture.
export function CameraControl({ attention, language, onPause }) {
  const t = TEXT[language];
  const { status } = attention;
  const running = status === 'on' || status === 'unreliable';
  const canStop = running || status === 'starting' || status === 'checking';
  const heading = running ? t.on : canStop ? t[status] : t.off;
  const reason = (!canStop || status === 'unreliable') && t[status];
  const rtl = language === 'ur';
  return <View testID="attention-camera-status" style={[styles.row, rtl && styles.rtl, running && styles.running]}>
    <ParentIcon name="camera" color={running ? colors.onMint : colors.brand} size={22} />
    <View accessible accessibilityLiveRegion="polite" style={styles.copy}>
      <Text style={[textStyle('label', language), styles.heading, running && styles.on, rtl && styles.right]}>
        {heading}
      </Text>
      {!!reason && <Text style={[textStyle('labelSm', language), styles.reason, rtl && styles.right]}>{reason}</Text>}
      {attention.historyError && <Text style={[textStyle('labelSm', language), styles.reason, rtl && styles.right]}>
        {t.historyError}
      </Text>}
    </View>
    {canStop && <Pressable testID="attention-camera-off" accessibilityRole="button" accessibilityLabel={t.stopLabel}
      onPress={attention.turnOff} style={({ pressed }) => [styles.stop, pressed && styles.pressed]}>
      <Text style={[textStyle('label', language), styles.stopText]}>{t.stop}</Text>
    </Pressable>}
    {onPause && <Pressable testID="pause-game" accessibilityRole="button" accessibilityLabel={t.pause}
      onPress={onPause} style={({ pressed }) => [styles.pauseButton, pressed && styles.pressed]}>
      <ParentIcon name="pause" color={colors.brand} size={21} />
    </Pressable>}
  </View>;
}

export function AttentionPause({ language, onResume, onChangeGame, voice }) {
  const t = TEXT[language];
  const [breathing, setBreathing] = useState(false);
  const finish = () => setBreathing(false);
  if (breathing) return <BreathingStep language={language} voice={voice} onSkip={finish} onDone={finish} />;
  return <View testID="attention-pause" style={styles.pause}>
    <ChildDoctor language={language} size={152} gesture="encourage" />
    <Text accessibilityLiveRegion="polite" style={[textStyle('headlineSm', language), styles.text]}>{t.rest}</Text>
    <ActionButton testID="resume-game" title={t.resume} variant="play" language={language} onPress={onResume}
      leading={<ParentIcon name="play" color={colors.card} />} />
    <ActionButton testID="breathing-break" title={t.breathe} variant="finish" language={language}
      onPress={() => setBreathing(true)} leading={<ParentIcon name="heart" color={colors.onMint} />} />
    {onChangeGame && <ActionButton testID="change-game" title={t.change} variant="soft" language={language}
      onPress={onChangeGame} leading={<ParentIcon name="game" />} />}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: spacing.sm,
    backgroundColor: colors.card, borderRadius: radius.input, borderWidth: 1, borderColor: colors.childChipBorder,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  running: { backgroundColor: colors.welcomeMint },
  rtl: { flexDirection: 'row-reverse' },
  right: { textAlign: 'right' },
  copy: { flex: 1, paddingVertical: spacing.xs },
  heading: { color: colors.brandInk },
  on: { color: colors.onMint },
  reason: { color: colors.welcomeBody },
  stop: { minHeight: touch.parent, maxWidth: '46%', justifyContent: 'center', paddingHorizontal: spacing.md,
    backgroundColor: colors.brand, borderRadius: radius.input },
  pressed: { opacity: 0.8 },
  pauseButton: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.input, backgroundColor: colors.welcomeSky },
  stopText: { textAlign: 'center', color: colors.onPrimary },
  text: { flexShrink: 1, textAlign: 'center', color: colors.brandInk },
  pause: { paddingVertical: spacing.lg, gap: spacing.lg },
});
