import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { ParentCard, ParentLoading } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { RESULT_TEXT } from './baselineResultText';
import { compareBaselines } from './baselineAnalysis';
import { BASELINE_TEXT, formatDate } from './baselineText';

function ResultBar({ item, label, language, previous }) {
  const t = RESULT_TEXT[language];
  const date = formatDate(item.date, language);
  const value = item.score == null ? t.noScore : `${item.score}%`;
  const rtl = language === 'ur';
  return <View style={styles.barGroup}>
    <View style={[styles.row, rtl && styles.reverse]}>
      <View style={styles.copy}>
        <Text style={[textStyle('label', language), styles.title]}>{label}</Text>
        <Text style={[textStyle('labelSm', language), styles.body]}>{date}</Text>
      </View>
      <Text style={[textStyle(item.score == null ? 'label' : 'headlineSm', language), styles.title]}>{value}</Text>
    </View>
    {item.score != null && <View style={[styles.track, rtl && styles.reverse]} accessible accessibilityRole="progressbar"
      accessibilityLabel={`${label} ${date}`} accessibilityValue={{ min: 0, max: 100, now: item.score }}>
      <View style={[styles.fill, previous && styles.previous, { width: `${item.score}%` }]} />
    </View>}
  </View>;
}

export default function BaselineComparison({ comparison, language, dashboard = false, onOpen }) {
  const t = RESULT_TEXT[language];
  const { latest, previous, change, differentAttempts, reason } = comparison;
  return <ParentCard testID="baseline-comparison" language={language} icon="chart"
    title={dashboard ? t.dashboard : t.comparison}>
    {previous && <ResultBar previous item={previous} label={t.previous} language={language} />}
    {(dashboard || previous) && <ResultBar item={latest} label={t.latest} language={language} />}
    {change == null
      ? <Text style={[textStyle('label', language), styles.body]}>{t[reason]}</Text>
      : <View style={[styles.delta, change > 0 && styles.gain]}>
        <Text testID="baseline-change" style={[textStyle('label', language), styles.title]}>{t.change(change)}</Text>
      </View>}
    {differentAttempts && <Text style={[textStyle('labelSm', language), styles.body]}>{t.different}</Text>}
    {onOpen && <ActionButton testID="open-baseline-results" language={language} variant="soft" title={t.open} onPress={onOpen} />}
  </ParentCard>;
}

export function BaselineDashboardCard({ history, error, retry, language, onOpen }) {
  if (error) return <ParentLoading language={language} error={BASELINE_TEXT[language].loadFailed} onRetry={retry} />;
  if (!history?.length) return null;
  return <BaselineComparison comparison={compareBaselines(history)} language={language} dashboard onOpen={onOpen} />;
}

const styles = StyleSheet.create({
  barGroup: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  copy: { flexGrow: 1, flexBasis: 120 },
  reverse: { flexDirection: 'row-reverse' },
  body: { color: colors.welcomeBody },
  title: { color: colors.brandInk },
  track: { height: 10, backgroundColor: colors.authSurface, flexDirection: 'row', borderRadius: radius.pill },
  fill: { backgroundColor: colors.brand, borderRadius: radius.pill },
  previous: { backgroundColor: colors.portalViolet },
  delta: { borderRadius: radius.input, backgroundColor: colors.portalSky, padding: 12 },
  gain: { backgroundColor: colors.welcomeMint },
});
