import React from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, spacing, textStyle } from '../theme';
import ActionButton from './ActionButton';
import ParentIcon from './ParentIcon';
import ScreenHeader from './ScreenHeader';

export default function ParentPage({ title, language, onBack, children }) {
  return <SafeAreaView style={styles.page}>
    <View style={styles.frame}>
      <ScreenHeader portal title={title} language={language} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets keyboardDismissMode="on-drag">
        {children}
      </ScrollView>
    </View>
  </SafeAreaView>;
}

export function ParentCard({ children, title, icon, language, action, style, testID, danger = false,
  iconColor = colors.brand, iconBackground = colors.portalSky }) {
  return <View testID={testID} style={[styles.card, style]}>
    {title && <View style={[styles.row, language === 'ur' && styles.flip]}>
      {icon && <ParentIcon name={icon} color={danger ? colors.error : iconColor}
        background={danger ? colors.pinError : iconBackground} />}
      <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.title, danger && styles.danger]}>{title}</Text>
      {action}
    </View>}
    {children}
  </View>;
}

export function ParentIntro({ title, description, language, image, icon, children }) {
  return <View style={[styles.row, styles.intro, image && styles.warm, language === 'ur' && styles.flip]}>
    {icon && <ParentIcon name={icon} background={colors.card} />}
    <View style={styles.copy}>
      {title && <Text style={[textStyle('labelLg', language), styles.ink]}>{title}</Text>}
      {description && <Text style={[textStyle('label', language), styles.body]}>{description}</Text>}
      {children}
    </View>
    {image && <Image accessible={false} source={image} resizeMode="contain" style={styles.art} />}
  </View>;
}

// A child's name can use a different script from the surrounding interface.
export function ProfileName({ children: name, language, testID }) {
  if (!name) return null;
  const script = /[\u0600-\u06ff]/.test(name) ? 'ur' : 'en';
  return <Text testID={testID} style={[textStyle('headlineSm', script), styles.ink,
    language === 'ur' ? styles.right : styles.left]}>{name}</Text>;
}

export function ParentLoading({ language, error, onRetry }) {
  const ur = language === 'ur';
  return <ParentCard style={styles.status}>
    {error ? <>
      <Text accessibilityRole="alert" style={[textStyle('body', language), styles.body]}>{error}</Text>
      <ActionButton language={language} variant="soft" title={ur ? 'دوبارہ کوشش کریں' : 'Try again'} onPress={onRetry} />
    </> : <ActivityIndicator accessible accessibilityLabel={ur ? 'لوڈ ہو رہا ہے' : 'Loading'} color={colors.brand} />}
  </ParentCard>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.portalPage },
  frame: { flex: 1, width: '100%', maxWidth: 580, alignSelf: 'center' },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.md },
  card: { borderRadius: radius.bubble, backgroundColor: colors.card, borderWidth: 1,
    borderColor: colors.portalLine, padding: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  flip: { flexDirection: 'row-reverse' },
  intro: { padding: spacing.md, borderRadius: radius.bubble, backgroundColor: colors.portalSky },
  warm: { backgroundColor: colors.welcomeApricot, paddingVertical: spacing.sm },
  art: { width: '38%', maxWidth: 136, aspectRatio: 1 },
  copy: { flex: 1, gap: spacing.xs },
  title: { color: colors.brandInk, flex: 1 },
  ink: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
  danger: { color: colors.error },
  status: { paddingVertical: spacing.lg },
  left: { textAlign: 'left' },
  right: { textAlign: 'right' },
});
