import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { GOAL_TYPES } from './goals';
import { GOALS_TEXT } from './goalsText';
import { PLAN, planEndDate } from './goalRules';
import { SCHEDULE_TEXT } from './goalScheduleText';

export function GoalPeriod({ goal, item, language, changed = false }) {
  const { plan } = goal;
  const t = SCHEDULE_TEXT[language];
  const daily = goal.type === GOAL_TYPES.DAILY_MINUTES;
  const status = plan.closedAt ? 'closed' : item?.status;
  const end = status === 'expired' || status === 'closed' ? t.ended : t.due;
  const state = changed ? t.changing : status ? t.status[status] : t.pending;
  const label = textStyle('labelSm', language);
  return <View style={styles.period}>
    <Text style={[label, styles.accent, status === 'expired' && styles.expired]}>
      {state} · {end} {planEndDate(plan)}
    </Text>
    <Text style={[label, styles.body]}>
      {item && !changed ? `${t.week} ${item.week}/${plan.weeks} · ${item.frequencyMet}/` : ''}
      {plan.frequency} {t.unit(daily, plan.frequency)} {t.weekly}
      {item && !changed ? ` · ${t.met} ${item.weeksMet}/${plan.weeks}` : ` · ${t.duration(plan.weeks)}`}
    </Text>
  </View>;
}

function Stepper({ label, value, min, max, set, language, disabled }) {
  const t = GOALS_TEXT[language];
  const button = (delta, icon, action) => {
    const next = value + delta;
    const locked = disabled || next < min || next > max;
    return <Pressable disabled={locked} accessibilityRole="button" accessibilityState={{ disabled: locked }}
      accessibilityLabel={`${action} ${label}`} onPress={() => set(next)}
      style={({ pressed }) => [styles.button, (pressed || locked) && styles.dim]}>
      <ParentIcon name={icon} color={colors.brand} size={19} />
    </Pressable>;
  };
  return <View style={[styles.row, language === 'ur' && styles.reverse]}>
    <Text style={[textStyle('label', language), styles.field]}>{label}</Text>
    {button(-1, 'minus', t.decrease)}
    <Text accessibilityLiveRegion="polite" style={[textStyle('labelLg'), styles.value]}>{value}</Text>
    {button(1, 'add', t.increase)}
  </View>;
}

export default function GoalSchedule({ goal, previous, language, disabled, onChange, onAction }) {
  const [expanded, setExpanded] = useState(false);
  const t = SCHEDULE_TEXT[language];
  const { plan } = goal;
  const old = previous?.goal;
  const renewed = old && plan.start !== old.plan.start;
  const closing = old && plan.closedAt && !old.plan.closedAt;
  const item = renewed || closing ? null : previous;
  const active = !previous || renewed || (!closing && previous.status === 'active');
  const changed = active && !renewed && old && (old.target !== goal.target ||
    old.plan.frequency !== plan.frequency || old.plan.weeks !== plan.weeks);
  const missedWeek = active && item?.missedWeek;
  const action = (title, name, variant = 'soft') => <ActionButton language={language} variant={variant}
    disabled={disabled} title={title} onPress={() => onAction(name)} />;
  const field = (key, label, min, max) => <Stepper language={language} label={label} min={min} max={max}
    value={plan[key]} disabled={disabled} set={(value) => onChange({ ...goal, plan: { ...plan, [key]: value } })} />;

  return <View style={styles.group}>
    <GoalPeriod goal={goal} item={item} language={language} changed={changed} />
    {item?.status === 'closed' && goal.skill && <Text style={[textStyle('label', language), styles.body]}>
      {t.closedTopic}
    </Text>}
    {item?.status === 'expired' && <Text style={[textStyle('label', language), styles.body]}>{t.reminder}</Text>}
    {active && <>
      <ActionButton variant="soft" title={expanded ? t.hide : t.edit} language={language}
        disabled={disabled} onPress={() => setExpanded((was) => !was)} />
      {expanded && <>
        {field('frequency', goal.type === GOAL_TYPES.DAILY_MINUTES ? t.days : t.sessions, 1, 7)}
        {field('weeks', t.weeks, item?.week || 1, PLAN.maxWeeks)}
      </>}
      {(renewed || changed) && <Text style={[textStyle('labelSm', language), styles.body]}>
        {renewed ? t.restart : t.updated}
      </Text>}
    </>}
    {renewed || closing ? action(t.undo, 'undo') : previous && <>
      {missedWeek && <Text style={[textStyle('label', language), styles.body]}>{t.missed}</Text>}
      {(!active || missedWeek) && action(t.renew, 'renew')}
      {previous.status !== 'closed' && action(t.close, 'close', 'quiet')}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  period: { gap: spacing.xs },
  accent: { color: colors.brand },
  expired: { color: colors.error },
  body: { color: colors.welcomeBody },
  group: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.portalLine, paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  field: { flex: 1, color: colors.brandInk },
  button: { width: touch.parent, height: touch.parent, borderRadius: radius.input, backgroundColor: colors.authSurface,
    justifyContent: 'center', alignItems: 'center' },
  value: { minWidth: 26, textAlign: 'center', color: colors.brandInk },
  dim: { opacity: 0.4 },
});
