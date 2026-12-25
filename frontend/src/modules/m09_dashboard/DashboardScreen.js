import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import ScreenHeader from '../../components/ScreenHeader';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import { GOAL_TYPES } from '../m01_onboarding/goals';
import { colourItem } from '../m03_games/colourContent';
import { objectItem } from '../m03_games/objectNamingContent';
import { soundItem } from '../m03_games/soundContent';
import ProgressSummary from './ProgressSummary';
import { DASHBOARD_TEXT } from './dashboardText';
import useDashboardStats from './useDashboardStats';

function Section({ title, icon, language, color, background, children }) {
  return (
    <View style={styles.card}>
      <View style={[styles.heading, language === 'ur' && styles.reverse]}>
        <ParentIcon name={icon} color={color} background={background} />
        <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.title]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Detail({ label, value, language }) {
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
  if (goal.type === GOAL_TYPES.SKILL) {
    return <Detail label={t.skillFocus} value={t.skills[goal.skill] || goal.skill} language={language} />;
  }
  const minutes = goal.type === GOAL_TYPES.DAILY_MINUTES;
  const label = minutes ? t.dailyMinutes : t.weeklyWords;
  const value = `${current} / ${target}${minutes ? ' ' + t.minuteUnit : ''}`;
  return (
    <View style={styles.goal} accessible accessibilityRole="progressbar"
      accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: percent, text: value }}>
      <Detail label={label} value={value} language={language} />
      <View style={[styles.track, language === 'ur' && styles.reverse]}>
        <View style={[styles.fill, minutes && styles.minutes, { width: `${percent}%` }]} />
      </View>
    </View>
  );
}

function promptName(id, language) {
  const item = objectItem(id) || colourItem(id) || soundItem(id);
  return item?.[language]?.word || id;
}

function ProgressDetails({ stats, language }) {
  const t = DASHBOARD_TEXT[language];
  const body = [textStyle('body', language), styles.body];
  const stress = stats.stressOverview;
  return (
    <>
      <Section icon="target" background={colors.welcomeSky} title={t.goalsHeading} language={language}>
        {stats.goalProgress.length === 0 && <Text style={body}>{t.noGoals}</Text>}
        {stats.goalProgress.map((item) => <Goal key={item.goal.id} item={item} language={language} />)}
      </Section>
      <Section icon="time" background={colors.welcomeApricot} color={colors.portalGold} title={t.recentHeading} language={language}>
        {stats.recentSessions.length === 0 && <Text style={body}>{t.noSessions}</Text>}
        {stats.recentSessions.map((s) => (
          <Detail key={s.clientId} language={language} label={t.activities[s.activity] || s.activity}
            value={t.sessionRow(s.correct, s.practiced, s.stars)} />
        ))}
      </Section>
      <Section icon="game" background={colors.portalLilac} color={colors.portalViolet} title={t.levelsHeading} language={language}>
        {stats.activityLevels.map(({ activity, level, unlocked }) => (
          <Detail key={activity} language={language} label={t.activities[activity] || activity} value={t.levelRow(level, unlocked)} />
        ))}
      </Section>
      <Section icon="bulb" color={colors.portalGold} background={colors.portalSun} title={t.hintsHeading} language={language}>
        {stats.topHintedPrompts.length === 0 && <Text style={body}>{t.noHints}</Text>}
        {stats.topHintedPrompts.map(({ promptId, hints }) => (
          <Detail key={promptId} language={language} label={promptName(promptId, language)} value={t.hintCount(hints)} />
        ))}
      </Section>
      <Section icon="heart" background={colors.welcomeMint} color={colors.onMint} title={t.calmHeading} language={language}>
        <Text style={body}>
          {stress.weeklyCount ? t.stressRow(stress.weeklyCount, stress.latestAvgStress, stress.latestPeakStress) : t.noStress}
        </Text>
        {stats.weeklyBreaksCount > 0 && <Text style={body}>{t.breaksRow(stats.weeklyBreaksCount)}</Text>}
        <Text style={[textStyle('labelSm', language), styles.note]}>{t.disclaimer}</Text>
      </Section>
    </>
  );
}

/** Parent progress dashboard for the selected child only (BR-19). */
export default function DashboardScreen({ childId, onBack, onOpenReports, offline = false, language: languageProp }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile();
  const activeId = childId ?? child?._id;
  const result = useDashboardStats(activeId, offline);
  return (
    <DashboardView {...result} phase={activeId ? result.phase : 'noChild'}
      name={child?._id === activeId ? child?.name : undefined} language={language} onBack={onBack} onOpenReports={onOpenReports} />
  );
}

export function DashboardView({ language, name, phase, stats, retry, onBack, onOpenReports }) {
  const t = DASHBOARD_TEXT[language];
  const busy = phase === 'loading' || phase === 'refreshing';
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.frame}>
        <ScreenHeader portal title={t.title} onBack={onBack} language={language} />
        <ScrollView contentContainerStyle={styles.content}>
          {phase !== 'ready' && (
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
          )}
          {stats && (
            <>
              <ProgressSummary stats={stats} language={language} name={name} onOpenReports={onOpenReports} />
              <ProgressDetails stats={stats} language={language} />
            </>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.portalPage },
  frame: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 600 },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.md },
  status: { backgroundColor: colors.welcomeSky, padding: spacing.md, gap: spacing.sm, borderRadius: radius.input },
  message: { flex: 1 },
  card: { padding: spacing.md, borderRadius: radius.bubble, backgroundColor: colors.card, gap: spacing.md, ...shadows.card },
  heading: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  title: { flex: 1, color: colors.brandInk },
  pair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
    rowGap: spacing.xs, columnGap: spacing.sm },
  label: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
  note: { color: colors.welcomeBody, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.portalLine },
  goal: { gap: spacing.sm },
  track: { flexDirection: 'row', height: 9, borderRadius: radius.pill, backgroundColor: colors.authSurface },
  reverse: { flexDirection: 'row-reverse' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  minutes: { backgroundColor: colors.portalViolet },
});
