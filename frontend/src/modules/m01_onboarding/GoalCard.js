import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { FieldError } from '../../components/FieldText';
import OptionPicker from '../../components/OptionPicker';
import ParentIcon from '../../components/ParentIcon';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { GOALS } from '../../utils/constants';
import { GOAL_TYPES, SKILLS } from './goals';
import { GOALS_TEXT } from './goalsText';

function IconButton({ icon, label, onPress, disabled, testID }) {
  const remove = icon === 'trash';
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, remove && styles.remove, (disabled || pressed) && styles.dim]}>
    <ParentIcon name={icon} size={remove ? 20 : 24} color={remove ? colors.error : colors.brand} />
  </Pressable>;
}

// Urdu keyboards can use either of the Arabic digit sets.
function readTarget(text) {
  const digits = text.replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 0x0660));
  return parseInt(digits.replace(/\D/g, ''), 10) || null;
}

function TargetPicker({ goal, index, language, onChange, disabled, invalid }) {
  const t = GOALS_TEXT[language];
  const weekly = goal.type === GOAL_TYPES.WEEKLY_WORDS;
  const min = weekly ? GOALS.WORDS_MIN : GOALS.MINUTES_MIN;
  const max = weekly ? GOALS.WORDS_MAX : GOALS.MINUTES_MAX;
  const unit = weekly ? t.wordsUnit : t.minutesUnit;
  const current = goal.target;
  const set = (target) => onChange(goal.id, { target });
  const adjust = (delta) => set(Math.max(min, Math.min(max, (current ?? 0) + delta)));

  return <View style={styles.picker}>
    <View style={styles.controls}>
      <IconButton icon="minus" testID={`decrease-${index}`} disabled={disabled || !current || current <= min}
        label={`${t.decrease} ${unit}`} onPress={() => adjust(-1)} />
      <TextInput testID={`target-${index}`} accessibilityLabel={unit} keyboardType="number-pad" maxLength={3}
        selectTextOnFocus editable={!disabled} value={current == null ? '' : String(current)}
        style={[textStyle('headlineMd'), styles.number, invalid && styles.invalid]}
        onChangeText={(text) => set(readTarget(text))} />
      <IconButton icon="add" testID={`increase-${index}`} disabled={disabled || current >= max}
        label={`${t.increase} ${unit}`} onPress={() => adjust(1)} />
    </View>
    <Text style={[textStyle('label', language), styles.unit]}>{min}–{max} {unit}</Text>
  </View>;
}

export default function GoalCard({ goal, index, error, language = 'en', onChange, onRemove, disabled = false }) {
  const t = GOALS_TEXT[language];
  const isSkill = goal.type === GOAL_TYPES.SKILL;
  const title = t[goal.type];
  const icon = isSkill ? 'bulb' : goal.type === GOAL_TYPES.WEEKLY_WORDS ? 'target' : 'time';
  const remove = <IconButton icon="trash" testID={`remove-${index}`} disabled={disabled}
    label={`${t.remove} ${isSkill ? t.skills[goal.skill] : title}`} onPress={() => onRemove(goal.id)} />;

  return <ParentCard testID={`goal-${index}`} title={title} language={language} icon={icon} action={remove} style={styles.card}>
    {isSkill
      ? <OptionPicker wrap language={language} disabled={disabled} label={t.skills[goal.skill]}
        options={SKILLS.map((value) => ({ value, label: t.skillChips[value] }))}
        value={goal.skill} onChange={(skill) => onChange(goal.id, { skill })} />
      : <TargetPicker goal={goal} index={index} language={language} onChange={onChange} disabled={disabled} invalid={!!error} />}
    <FieldError language={language}>{error && t.errors[error]}</FieldError>
  </ParentCard>;
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  picker: { gap: spacing.xs },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { alignItems: 'center', justifyContent: 'center', width: touch.parent, height: touch.parent,
    borderRadius: radius.input, backgroundColor: colors.authSurface },
  remove: { backgroundColor: 'transparent' },
  dim: { opacity: 0.4 },
  number: { flex: 1, minHeight: touch.field, paddingVertical: spacing.xs, textAlign: 'center', color: colors.brandInk,
    borderWidth: 1, borderColor: colors.authBorder, borderRadius: radius.input },
  invalid: { borderColor: colors.error },
  unit: { textAlign: 'center', color: colors.welcomeBody },
});
