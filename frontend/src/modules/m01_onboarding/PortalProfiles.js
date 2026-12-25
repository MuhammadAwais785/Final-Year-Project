import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, shadows, spacing, textStyle, touch } from '../../theme';
import { PORTAL_TEXT } from './portalText';

function ProfileChoice({ profile, selected, onSelect, language }) {
  const rtl = language === 'ur';
  const t = PORTAL_TEXT[language];
  const { name, age } = profile;
  const script = /[\u0600-\u06FF]/.test(name) ? 'ur' : 'en';
  const details = [age != null && t.age(age), t.languages[profile.language]].filter(Boolean).join('  ·  ');
  return (
    <Pressable
      testID={`option-${profile._id}`}
      accessibilityRole="radio"
      accessibilityLabel={[name, details].filter(Boolean).join(', ')}
      accessibilityState={{ selected }}
      onPress={() => onSelect(profile)}
      style={({ pressed }) => [styles.row, styles.choice, rtl && styles.reverse, selected && styles.active, pressed && styles.pressed]}>
      <ParentIcon name="child" size={26} color={selected ? colors.brand : colors.portalViolet}
        background={selected ? colors.welcomeSky : colors.portalLilac} />
      <View style={styles.copy}>
        <Text style={[textStyle('labelLg', script), styles.title, rtl ? styles.right : styles.left]}>{name}</Text>
        {!!details && <Text style={[textStyle('label', language), styles.detail]}>{details}</Text>}
      </View>
      <View style={[styles.radio, selected && styles.checked]}>
        {selected && <ParentIcon name="check" size={15} color={colors.card} />}
      </View>
    </Pressable>
  );
}

export default function PortalProfiles({ profiles, child, onSelect, onAdd, language }) {
  const t = PORTAL_TEXT[language];
  const rtl = language === 'ur';
  const { width, fontScale } = useWindowDimensions();
  const stack = width / fontScale < 335;
  // A newly created profile can be selected before the server list refreshes.
  const options = child?._id && !profiles.some((p) => p._id === child._id) ? [child, ...profiles] : profiles;
  return (
    <View style={styles.card}>
      <View style={[styles.row, rtl && styles.reverse, stack && styles.stacked]}>
        <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.title]}>{t.activeChild}</Text>
        {options.length > 0 && (
          <Pressable testID="nav-add-child" accessibilityRole="button" onPress={onAdd}
            style={({ pressed }) => [styles.row, rtl && styles.reverse, styles.add, pressed && styles.pressed]}>
            <ParentIcon name="add" size={18} />
            <Text style={[textStyle('label', language), styles.addText]}>{t.addChild}</Text>
          </Pressable>
        )}
      </View>
      {options.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[textStyle('body', language), styles.detail]}>{t.noChild}</Text>
          <ActionButton variant="brand" testID="nav-add-child" title={t.addChild} onPress={onAdd} language={language} />
        </View>
      ) : (
        <View accessibilityRole="radiogroup" accessibilityLabel={t.activeChild} style={styles.list}>
          {options.map((profile) => (
            <ProfileChoice key={profile._id} profile={profile} selected={profile._id === child?._id}
              onSelect={onSelect} language={language} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.bubble, padding: spacing.md,
    paddingTop: spacing.sm, gap: spacing.xs, ...shadows.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  stacked: { flexDirection: 'column', alignItems: 'stretch', paddingTop: spacing.sm, gap: 0 },
  title: { color: colors.brandInk, flexShrink: 1 },
  left: { textAlign: 'left' },
  right: { textAlign: 'right' },
  add: { minHeight: touch.parent, gap: spacing.xs, justifyContent: 'center' },
  addText: { color: colors.brand },
  pressed: { opacity: 0.7 },
  list: { gap: spacing.sm },
  empty: { gap: spacing.md, paddingTop: spacing.sm },
  choice: { padding: 12, gap: 12, borderRadius: radius.input, borderWidth: 1, borderColor: colors.portalLine },
  active: { borderColor: colors.brand, backgroundColor: colors.authFocus },
  copy: { flex: 1, gap: spacing.xs },
  detail: { color: colors.welcomeBody },
  radio: { height: 22, width: 22, borderWidth: 1.5, borderColor: colors.authHint, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: colors.brand, borderColor: colors.brand },
});
