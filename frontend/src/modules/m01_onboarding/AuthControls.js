import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadows, spacing, textStyle, touch } from '../../theme';
import { AUTH_TEXT } from './authText';

const icons = {
  mail: require('../../assets/auth/mail.png'),
  lock: require('../../assets/auth/lock.png'),
  person: require('../../assets/auth/person.png'),
  code: require('../../assets/auth/code.png'),
  keypad: require('../../assets/auth/keypad.png'),
  wifi: require('../../assets/auth/wifi.png'),
  eye: require('../../assets/auth/eye.png'),
  hidden: require('../../assets/auth/hidden.png'),
  play: require('../../assets/auth/play.png'),
};

export function AuthIcon({ name, color = colors.authHint }) {
  return <Image source={icons[name]} accessible={false} fadeDuration={0} style={[styles.icon, { tintColor: color }]} />;
}

export function PasswordToggle({ buttonID, language, visible, onPress, disabled }) {
  const t = AUTH_TEXT[language];
  return (
    <Pressable testID={buttonID} onPress={onPress} disabled={disabled}
      accessibilityRole="button" accessibilityLabel={visible ? t.hide : t.show}
      accessibilityState={{ disabled }} style={styles.eye}>
      <AuthIcon name={visible ? 'hidden' : 'eye'} />
    </Pressable>
  );
}

export function AuthTabs({ mode, language, onChange, disabled }) {
  return (
    <View accessibilityRole="radiogroup" style={[styles.track, language === 'ur' && styles.rtl]}>
      {['login', 'register'].map((value) => {
        const selected = mode === value;
        const title = AUTH_TEXT[language].modes[value];
        return (
          <Pressable key={value} testID={`option-${value}`}
            accessibilityRole="radio" accessibilityLabel={title}
            accessibilityState={{ selected, disabled }} disabled={disabled}
            onPress={() => { if (!selected) onChange(value); }}
            style={({ pressed }) => [styles.tab, selected && styles.selected, pressed && styles.pressed]}>
            <Text style={[textStyle(language === 'ur' ? 'label' : 'labelLg', language),
              styles.text, selected && styles.activeText]}>
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { width: 21, height: 21 },
  eye: { width: touch.parent, minHeight: touch.parent, justifyContent: 'center', alignItems: 'center' },
  track: { flexDirection: 'row', padding: spacing.xs, backgroundColor: colors.authSurface, borderRadius: radius.input },
  rtl: { flexDirection: 'row-reverse' },
  tab: {
    flex: 1, minHeight: touch.parent, paddingHorizontal: spacing.xs, paddingVertical: spacing.xs,
    justifyContent: 'center', alignItems: 'center', borderRadius: 12,
  },
  selected: { backgroundColor: colors.card, ...shadows.card },
  text: { textAlign: 'center', fontSize: 15, color: colors.welcomeBody },
  activeText: { color: colors.brand },
  pressed: { opacity: 0.7 },
});
