import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { GoalPeriod } from '../m01_onboarding/GoalSchedule';
import { SCHEDULE_TEXT } from '../m01_onboarding/goalScheduleText';
import { GOAL_TYPES } from '../m01_onboarding/goals';
import { DASHBOARD_TEXT } from './dashboardText';

export function Detail({ label, value, language }) {
  return (
    <View style={[styles.pair, language === 'ur' && styles.reverse]}>
      <Text style={[textStyle('label', language), styles.label]}>{label}</Text>
      <Text style={[textStyle('label', language), styles.body]}>{value}</Text>
    </View>
  );
}

function Goal({ item, language }) {
  const t = DASHBOARD_TEXT[language];
  const { goal, target, current, percent } = item;
  if (goal.type === GOAL_TYPES.SKILL && !goal.plan) {
    const describe = goal.skill === 'sounds' ? t.copiedThisWeek : t.namedThisWeek;
    return <Detail label={t.skills[goal.skill] || t.skillFocus} value={describe(current)} language={language} />;
  }
  const minutes = goal.type === GOAL_TYPES.DAILY_MINUTES;
  const dailyLabel = item.status && item.status !== 'active' ? SCHEDULE_TEXT[language].practice : t.dailyMinutes;
  const label = goal.plan?.title || t.skills[goal.skill] || (minutes ? dailyLabel : t.weeklyWords);
  const value = `${current} / ${target}${minutes ? ' ' + t.minuteUnit : ''}`;
  return (
    <View style={styles.goal}>
      <View accessible accessibilityRole="progressbar"
        accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: percent, text: value }}>
        <Detail label={label} value={value} language={language} />
      </View>
      <View style={[styles.track, language === 'ur' && styles.reverse]}>
        <View style={[styles.fill, minutes && styles.minutes, { width: `${percent}%` }]} />
      </View>
      {goal.plan && <GoalPeriod goal={goal} item={item} language={language} />}
    </View>
  );
}

export function CurrentGoals({ items, title, language, onOpenGoals }) {
  const t = DASHBOARD_TEXT[language];
  return <ParentCard icon="target" title={title || t.goalsHeading} language={language}>
    {items.length === 0 && <Text style={[textStyle('body', language), styles.body]}>{t.noGoals}</Text>}
    {items.map((item) => <Goal key={item.goal.id} item={item} language={language} />)}
    {onOpenGoals && <ActionButton variant="soft" title={SCHEDULE_TEXT[language].reviewGoals}
      language={language} onPress={onOpenGoals} />}
  </ParentCard>;
}

export function ProgressStatus({ phase, language, retry }) {
  const t = DASHBOARD_TEXT[language];
  const busy = phase === 'loading' || phase === 'refreshing';
  if (phase === 'ready') return null;
  return (
    <View style={styles.status}>
      <View style={[styles.heading, language === 'ur' && styles.reverse]}>
        {busy && <ActivityIndicator color={colors.brand} />}
        <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.body, styles.message]}>
          {t[phase]}
        </Text>
      </View>
      {(phase === 'local' || phase === 'error') && (
        <ActionButton testID="retry-dashboard" variant="brand" title={t.retry} language={language} onPress={retry} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  status: { backgroundColor: colors.welcomeSky, padding: spacing.md, gap: spacing.sm, borderRadius: radius.input },
  message: { flex: 1 },
  heading: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  pair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
    rowGap: spacing.xs, columnGap: spacing.sm },
  label: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
  goal: { gap: spacing.sm },
  track: { flexDirection: 'row', height: 9, borderRadius: radius.pill, backgroundColor: colors.authSurface },
  reverse: { flexDirection: 'row-reverse' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  minutes: { backgroundColor: colors.portalViolet },
});
