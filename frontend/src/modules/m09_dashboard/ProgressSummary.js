import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { DASHBOARD_TEXT } from './dashboardText';

export default function ProgressSummary({ name, stats, language, onOpenReports }) {
  const rtl = language === 'ur';
  const reverse = rtl && styles.reverse;
  const t = DASHBOARD_TEXT[language];
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 330;
  const script = /[\u0600-\u06FF]/.test(name) ? 'ur' : 'en';
  const metrics = [
    [t.sessions, stats.weeklySessionsCount],
    [t.minutes, stats.weeklyMinutes],
    [t.correct, stats.weeklyCorrect],
  ];

  return (
    <View style={styles.summary}>
      <View style={[styles.profile, reverse]}>
        {!!name && (
          <Text style={[textStyle('headlineMd', script), styles.name, rtl ? styles.right : styles.left]}>{name}</Text>
        )}
        <View style={[styles.stars, reverse]} accessible accessibilityLabel={`${t.totalStars} ${stats.totalStars}`}>
          <ParentIcon name="star" size={19} color={colors.onStar} />
          <Text style={[textStyle('labelLg'), styles.gold]}>{stats.totalStars}</Text>
          <Text style={[textStyle('labelSm', language), styles.gold]}>{t.totalStars}</Text>
        </View>
      </View>
      <Text style={[textStyle('label', language), styles.period]}>{t.period}</Text>
      <View style={[styles.metrics, reverse, compact && styles.stacked]}>
        {metrics.map(([label, value]) => (
          <View key={label} accessible accessibilityLabel={`${label} ${value}`}
            style={compact ? [styles.inline, reverse] : styles.metric}>
            <Text style={[textStyle('headlineMd'), styles.white]}>{value}</Text>
            <Text style={[textStyle('label', language), styles.metricLabel]}>{label}</Text>
          </View>
        ))}
      </View>
      {onOpenReports && (
        <Pressable testID="open-reports" accessibilityRole="button" accessibilityLabel={t.openReports}
          onPress={onOpenReports} style={({ pressed }) => [styles.report, reverse, pressed && styles.pressed]}>
          <ParentIcon name="report" color={colors.card} size={20} />
          <Text style={[textStyle('label', language), styles.reportLabel]}>{t.openReports}</Text>
          <ParentIcon name="chevron" size={18} color={colors.card} rtl={rtl} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { borderRadius: radius.bubble, backgroundColor: colors.brand, padding: spacing.screen, paddingBottom: spacing.md },
  profile: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  name: { color: colors.onPrimary, flexShrink: 1 },
  left: { textAlign: 'left' },
  right: { textAlign: 'right' },
  stars: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.portalSun, gap: spacing.xs,
    paddingHorizontal: 10, paddingVertical: spacing.xs, borderRadius: radius.input },
  gold: { color: colors.onStar, flexShrink: 1 },
  period: { color: colors.onBrandMuted, paddingTop: spacing.md, paddingBottom: spacing.sm },
  metrics: { flexDirection: 'row', gap: spacing.xs },
  metric: { flex: 1, alignItems: 'center', gap: spacing.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  stacked: { flexDirection: 'column' },
  white: { color: colors.onPrimary },
  metricLabel: { color: colors.onBrandMuted, textAlign: 'center', flexShrink: 1 },
  report: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.sky, minHeight: touch.parent, marginTop: spacing.md, marginBottom: -spacing.sm },
  reportLabel: { flex: 1, color: colors.onPrimary },
  pressed: { opacity: 0.75 },
});
