import React from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import layers from '../../assets/doctor/layers';
import { FieldError, FieldLabel } from '../../components/FieldText';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle } from '../../theme';
import { AVATAR } from '../../utils/constants';
import { AVATAR_TEXT } from './avatarText';

function Choice({ id, label, language, image, selected, accessory, conflict, disabled, onPress, stacked }) {
  const rtl = language === 'ur';
  return <Pressable testID={'wardrobe-' + id} accessibilityLabel={label}
    accessibilityRole={accessory ? 'checkbox' : 'radio'} accessibilityState={{ checked: selected, disabled }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.choice, !stacked && styles.column, selected && styles.selected, conflict && styles.conflict,
      (pressed || disabled) && styles.dim]}>
    <Image source={image.source} accessible={false} resizeMode="contain" fadeDuration={0} style={styles.icon} />
    <Text style={[textStyle('labelSm', language), styles.label, conflict && styles.error]}>{label}</Text>
    {selected && <View style={[styles.tick, rtl ? styles.left : styles.right, conflict && styles.warning]}>
      <ParentIcon name="check" size={13} color={colors.card} />
    </View>}
  </Pressable>;
}

// Radio buttons choose one outfit. Accessories are independent checkboxes.
// Keep the conflicting selection visible so the parent can undo either choice.
export default function DoctorWardrobe({ appearance, onChange, disabled, error, language }) {
  const t = AVATAR_TEXT[language];
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 320 || fontScale > 1.25;
  const row = [styles.row, language === 'ur' && styles.reverse, stacked && styles.large];
  const common = { language, disabled, stacked };
  const capImage = appearance.outfit === 'green' ? layers.green_cap : layers.blue_cap;
  return <>
    <View accessibilityRole="radiogroup" accessibilityLabel={t.outfit}>
      <FieldLabel language={language}>{t.outfit}</FieldLabel>
      <View style={row}>
        {AVATAR.OUTFITS.map((id) => <Choice key={id} {...common} id={id} label={t.items[id]}
          image={layers[id + '_icon']} selected={appearance.outfit === id}
          conflict={!!error && appearance.outfit === id} onPress={() => onChange({ ...appearance, outfit: id })} />)}
      </View>
    </View>
    <View>
      <FieldLabel language={language}>{t.accessories}</FieldLabel>
      <View style={row}>
        {AVATAR.ACCESSORIES.map((id) => <Choice key={id} {...common} id={id} label={t.items[id]} accessory
          image={id === 'cap' ? capImage : layers[id]} selected={appearance[id]}
          conflict={!!error && id === 'cap'} onPress={() => onChange({ ...appearance, [id]: !appearance[id] })} />)}
      </View>
      <FieldError language={language}>{error}</FieldError>
    </View>
  </>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  large: { flexDirection: 'column' },
  column: { flex: 1 },
  choice: {
    minHeight: 92, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.input, borderWidth: 1.5, borderColor: colors.portalLine, backgroundColor: colors.portalPage,
    paddingTop: 15, paddingBottom: spacing.sm, paddingHorizontal: spacing.xs, gap: spacing.sm,
  },
  selected: { borderColor: colors.brand, backgroundColor: colors.portalSky },
  dim: { opacity: 0.6 },
  conflict: { borderColor: colors.error, backgroundColor: colors.pinError },
  icon: { width: 54, height: 40 },
  label: { color: colors.brandInk, textAlign: 'center' },
  error: { color: colors.error },
  tick: { position: 'absolute', top: 4, backgroundColor: colors.brand, width: 18, height: 18,
    borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  left: { left: 4 },
  right: { right: 4 },
  warning: { backgroundColor: colors.error },
});
