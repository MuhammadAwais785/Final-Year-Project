import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import ChildDoctor from './ChildDoctor';

const TEXT = {
  en: {
    on: 'Camera on', off: 'Camera off', stop: 'Turn off', stopLabel: 'Turn off camera for this game',
    checking: 'Checking camera…', starting: 'Starting camera…',
    parentOff: 'Enable in Parent Portal → Consent & permissions.',
    phoneOff: 'Ask a parent to allow camera access in phone settings.',
    gameOff: 'Off for this game. Reopen the game to use it again.',
    updateNeeded: 'Update the app to use the camera.',
    unavailable: 'Camera unavailable. You can keep playing.',
    rest: 'Take a moment. We can play when you’re ready.', resume: 'Keep playing',
  },
  ur: {
    on: 'کیمرہ چل رہا ہے', off: 'کیمرہ بند ہے', stop: 'بند کریں', stopLabel: 'اس کھیل کے لیے کیمرہ بند کریں',
    checking: 'کیمرے کی اجازت دیکھی جا رہی ہے…', starting: 'کیمرہ شروع ہو رہا ہے…',
    parentOff: 'والدین کے پورٹل میں اجازت نامہ اور پرائیویسی سے کیمرہ آن کریں۔',
    phoneOff: 'والدین سے کہیں کہ فون کی سیٹنگز میں کیمرے کی اجازت دیں۔',
    gameOff: 'اس کھیل کے لیے بند ہے۔ کیمرہ استعمال کرنے کے لیے کھیل دوبارہ کھولیں۔',
    updateNeeded: 'کیمرہ استعمال کرنے کے لیے ایپ اپ ڈیٹ کریں۔',
    unavailable: 'کیمرہ دستیاب نہیں۔ آپ کھیل جاری رکھ سکتے ہیں۔',
    rest: 'تھوڑا آرام کر لو۔ جب تیار ہو تو پھر کھیلیں گے۔', resume: 'کھیل جاری رکھیں',
  },
};

// A child or guardian may turn the camera off for this game. Only parent
// settings can grant permission. This control cannot enable capture.
export function CameraControl({ attention, language }) {
  const t = TEXT[language];
  const { status } = attention;
  const running = status === 'on';
  const canStop = running || status === 'starting';
  const heading = canStop || status === 'checking' ? t[status] : t.off;
  const reason = !canStop && status !== 'checking' && t[status];
  const rtl = language === 'ur';
  return <View testID="attention-camera-status" style={[styles.row, rtl && styles.rtl, running && styles.running]}>
    <ParentIcon name="camera" color={running ? colors.onMint : colors.brand} size={22} />
    <View accessible accessibilityLiveRegion="polite" style={styles.copy}>
      <Text style={[textStyle('label', language), styles.heading, running && styles.on, rtl && styles.right]}>
        {heading}
      </Text>
      {!!reason && <Text style={[textStyle('labelSm', language), styles.reason, rtl && styles.right]}>{reason}</Text>}
    </View>
    {canStop && <Pressable testID="attention-camera-off" accessibilityRole="button" accessibilityLabel={t.stopLabel}
      onPress={attention.turnOff} style={({ pressed }) => [styles.stop, pressed && styles.pressed]}>
      <Text style={[textStyle('label', language), styles.stopText]}>{t.stop}</Text>
    </Pressable>}
  </View>;
}

export function AttentionPause({ language, onResume }) {
  const t = TEXT[language];
  return <View testID="attention-pause" style={styles.pause}>
    <ChildDoctor language={language} size={152} gesture="encourage" />
    <Text accessibilityLiveRegion="polite" style={[textStyle('headlineSm', language), styles.text]}>{t.rest}</Text>
    <ActionButton testID="resume-game" title={t.resume} variant="play" language={language} onPress={onResume}
      leading={<ParentIcon name="play" color={colors.card} />} />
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
  stopText: { textAlign: 'center', color: colors.onPrimary },
  text: { flexShrink: 1, textAlign: 'center', color: colors.brandInk },
  pause: { paddingVertical: spacing.lg, gap: spacing.lg },
});
