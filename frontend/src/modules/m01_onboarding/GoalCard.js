import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { FieldError } from '../../components/FieldText';
import TextField from '../../components/TextField';
import GoalSchedule from './GoalSchedule';
import { PLAN, targetLimit } from './goalRules';
import { SCHEDULE_TEXT } from './goalScheduleText';
import ParentIcon from '../../components/ParentIcon';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { GOALS } from '../../utils/constants';
import { GOAL_TYPES, practiceSplit } from './goals';
import { GOALS_TEXT } from './goalsText';

function IconButton({ icon, label, onPress, disabled, testID }) {
  return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, (disabled || pressed) && styles.dim]}>
    <ParentIcon name={icon} size={24} color={colors.brand} />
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
  const skill = goal.type === GOAL_TYPES.SKILL;
  const min = skill ? 1 : weekly ? GOALS.WORDS_MIN : GOALS.MINUTES_MIN;
  const max = skill ? targetLimit(goal.skill) : weekly ? GOALS.WORDS_MAX : GOALS.MINUTES_MAX;
  const unit = skill ? SCHEDULE_TEXT[language].items : weekly ? t.wordsUnit : t.minutesUnit;
  const current = goal.target;
  const set = (target) => onChange({ ...goal, target });
  const adjust = (delta) => set(Math.max(min, Math.min(max, (current ?? 0) + delta)));

  return <View style={styles.picker}>
    <View style={[styles.controls, language === 'ur' && styles.reverse]}>
      <IconButton icon="minus" testID={`decrease-${index}`} disabled={disabled || !current || current <= min}
        label={`${t.decrease} ${unit}`} onPress={() => adjust(-1)} />
      <TextInput testID={`target-${index}`} accessibilityLabel={skill ? `${t.skills[goal.skill]} ${unit}` : unit} keyboardType="number-pad" maxLength={3}
        selectTextOnFocus editable={!disabled} value={current == null ? '' : String(current)}
        style={[textStyle('headlineMd'), styles.number, invalid && styles.invalid]}
        onChangeText={(text) => set(readTarget(text))} />
      <IconButton icon="add" testID={`increase-${index}`} disabled={disabled || current >= max}
        label={`${t.increase} ${unit}`} onPress={() => adjust(1)} />
    </View>
    <Text style={[textStyle('label', language), styles.unit]}>{min}–{max} {unit}</Text>
  </View>;
}

export default function GoalCard({ goal, index, error, language = 'en', previous, onChange, onAction, disabled = false }) {
  const t = GOALS_TEXT[language];
  const daily = goal.type === GOAL_TYPES.DAILY_MINUTES;
  const split = daily && practiceSplit(goal.target);
  const skill = goal.type === GOAL_TYPES.SKILL;
  const copy = SCHEDULE_TEXT[language];
  const title = skill ? t.skills[goal.skill] : t[goal.type];
  const editing = !previous || goal.plan.start !== previous.goal.plan.start ||
    (!goal.plan.closedAt && previous.status === 'active');

  return <ParentCard testID={`goal-${index}`} title={title} language={language} style={styles.card}
    icon={daily ? 'time' : 'target'} iconColor={daily ? colors.portalViolet : colors.brand}
    iconBackground={daily ? colors.portalLilac : colors.portalSky}>
    {editing ? <>
      {skill && <TextField language={language} label={copy.custom} outlined editable={!disabled}
        maxLength={PLAN.titleLimit} value={goal.plan.title || ''} placeholder={title}
        onChangeText={(name) => onChange({ ...goal, plan: { ...goal.plan, title: name } })} />}
      <Text style={[textStyle('label', language), styles.body]}>{skill ? copy.mastery : daily ? t.timeHelp : t.wordsHelp}</Text>
      <TargetPicker goal={goal} index={index} language={language} onChange={onChange} disabled={disabled} invalid={!!error} />
      {split && <View style={styles.tip}>
        <Text style={[textStyle('label', language), styles.tipText]}>{t.timeExample(...split)}</Text>
      </View>}
    </> : <Text style={[textStyle('label', language), styles.body]}>
      {goal.plan.title ? `${goal.plan.title} · ` : ''}{previous.current} / {previous.target}
    </Text>}
    <FieldError language={language}>{error && t.errors[error]}</FieldError>
    <GoalSchedule goal={goal} previous={previous} language={language} disabled={disabled}
      onChange={onChange} onAction={onAction} />
  </ParentCard>;
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  picker: { gap: spacing.xs },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  button: { alignItems: 'center', justifyContent: 'center', width: touch.parent, height: touch.parent,
    borderRadius: radius.input, backgroundColor: colors.authSurface },
  reverse: { flexDirection: 'row-reverse' },
  body: { color: colors.welcomeBody },
  tip: { padding: 12, backgroundColor: colors.portalLilac, borderRadius: radius.input },
  tipText: { color: colors.brandInk },
  dim: { opacity: 0.4 },
  number: { flex: 1, minHeight: touch.field, paddingVertical: spacing.xs, textAlign: 'center', color: colors.brandInk,
    borderWidth: 1, borderColor: colors.authBorder, borderRadius: radius.input },
  invalid: { borderColor: colors.error },
  unit: { textAlign: 'center', color: colors.welcomeBody },
});
