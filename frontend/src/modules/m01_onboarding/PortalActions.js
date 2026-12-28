import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, shadows, spacing, textStyle, touch } from '../../theme';
import { PORTAL_TEXT } from './portalText';

const settings = [
  { key: 'goals', to: 'Goals', icon: 'target', color: colors.brand, background: colors.welcomeSky },
  { key: 'difficulty', to: 'Difficulty', icon: 'chart', color: colors.onMint, background: colors.welcomeMint },
  { key: 'baseline', to: 'Baseline', icon: 'clipboard', color: colors.portalViolet, background: colors.portalLilac },
  { key: 'consent', to: 'Consent', icon: 'consent', color: colors.onMint, background: colors.welcomeMint },
  { key: 'avatar', to: 'AvatarSettings', icon: 'doctor', color: colors.portalGold, background: colors.welcomeApricot },
  { key: 'calmingSounds', to: 'CalmingSounds', icon: 'speaker', color: colors.brand, background: colors.welcomeSky },
  { key: 'parentNotifications', to: 'ParentNotifications', icon: 'consent', color: colors.portalViolet, background: colors.portalLilac },
];

function Shortcut({ name, label, icon, onPress, language, stacked }) {
  const rtl = language === 'ur';
  const primary = name === 'dashboard';
  const ink = primary ? colors.onPrimary : colors.onStar;
  return (
    <Pressable testID={`nav-${name}`} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.tile, !stacked && styles.column, primary ? styles.teal : styles.gold, pressed && styles.pressed]}>
      <View style={[styles.tileTop, rtl && styles.reverse]}>
        <ParentIcon name={icon} color={ink} size={27} />
        <ParentIcon name="chevron" size={18} color={ink} rtl={rtl} />
      </View>
      <Text style={[textStyle('labelLg', language), { color: ink }]}>
        {rtl || stacked ? label : label.replace(' ', '\n')}
      </Text>
    </Pressable>
  );
}

function ActionRow({ id, label, icon, color, background, onPress, language, divider }) {
  const rtl = language === 'ur';
  const logout = id === 'logout';
  return (
    <Pressable testID={`nav-${id}`} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.row, rtl && styles.reverse, divider && styles.divider, pressed && styles.pressed]}>
      <ParentIcon name={icon} color={color} background={background} />
      <Text style={[textStyle('label', language), styles.label, !rtl && styles.english, logout && styles.logout]}>{label}</Text>
      {!logout && <ParentIcon name="chevron" color={colors.authHint} size={18} rtl={rtl} />}
    </Pressable>
  );
}

export default function PortalActions({ childId, language, onNavigate, onLogout, syncCard }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 340;
  const rtl = language === 'ur';
  const t = PORTAL_TEXT[language];
  return (
    <>
      {!!childId && (
        <>
          <View style={[styles.shortcuts, rtl && styles.reverse, stacked && styles.stacked]}>
            <Shortcut name="dashboard" label={t.dashboard} icon="chart" stacked={stacked}
              onPress={() => onNavigate('Dashboard')} language={language} />
            <Shortcut name="reports" label={t.reports} icon="report" stacked={stacked}
              onPress={() => onNavigate('Reports')} language={language} />
          </View>
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.heading]}>{t.settings}</Text>
            <View style={styles.group}>
              {settings.map(({ key, to, icon, color, background }, index) => (
                <ActionRow key={key} id={key} label={t[key]} icon={icon} color={color} background={background}
                  language={language} onPress={() => onNavigate(to)} divider={index > 0} />
              ))}
            </View>
          </View>
          {syncCard}
        </>
      )}
      <View style={styles.group}>
        <ActionRow id="account" label={t.account} icon="account" background={colors.welcomeSky}
          language={language} onPress={() => onNavigate('AccountSettings')} />
        <ActionRow id="logout" label={t.logout} icon="logout" color={colors.error} background={colors.errorLight}
          language={language} onPress={onLogout} divider />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  shortcuts: { flexDirection: 'row', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  stacked: { flexDirection: 'column' },
  tile: { borderRadius: 20, padding: spacing.md, gap: spacing.md },
  column: { flex: 1 },
  teal: { backgroundColor: colors.brand },
  gold: { backgroundColor: colors.portalSun },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { gap: 12, paddingTop: spacing.xs },
  heading: { color: colors.brandInk, paddingHorizontal: spacing.xs },
  group: { backgroundColor: colors.card, paddingHorizontal: spacing.md, borderRadius: radius.bubble, ...shadows.card },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: touch.parent, paddingVertical: 12, gap: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.portalLine },
  label: { flex: 1, color: colors.brandInk },
  english: { fontSize: 16, lineHeight: 23 },
  logout: { color: colors.error },
  pressed: { opacity: 0.75 },
});
