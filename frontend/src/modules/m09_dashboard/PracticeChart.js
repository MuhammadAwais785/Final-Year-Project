import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { PRACTICE_TEXT, pointLabel } from './practiceText';
import TrendPlot from './TrendPlot';

const METRICS = ['sessions', 'minutes', 'correct'];

function DayButton({ previous = false, language, disabled, onPress, line }) {
  const t = PRACTICE_TEXT[language];
  return <Pressable testID={previous ? 'previous-point' : 'next-point'} onPress={onPress}
    accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    accessibilityLabel={previous ? t.previous : t.next}
    style={({ pressed }) => [styles.arrow, (pressed || disabled) && styles.dim]}>
    <ParentIcon name="chevron" size={19} color={line ? colors.brand : colors.card}
      rtl={previous !== (language === 'ur')} />
  </Pressable>;
}

export default function PracticeChart({ practice, language, title, line = false }) {
  const t = PRACTICE_TEXT[language];
  const rtl = language === 'ur';
  const reverse = rtl && styles.reverse;
  const [metric, setMetric] = useState('sessions');
  const [selectedDay, setSelectedDay] = useState(null);
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 315;
  const { daily, sessions, activeDays } = practice;
  const index = daily.findIndex((day) => day.day === selectedDay);
  const recent = daily.reduce((last, day, i) => day.sessions ? i : last, daily.length - 1);
  const selected = index < 0 ? recent : index;
  const select = (i) => setSelectedDay(daily[i].day);
  const ink = line ? colors.brandInk : colors.card;
  const secondary = line ? colors.welcomeBody : colors.chartTick;
  const highlight = line ? colors.chartTeal : colors.chartMint;
  const divider = line ? colors.chartTrack : colors.chartGrid;
  const current = pointLabel(daily[selected], metric, language);

  return <View style={[styles.card, line ? styles.paper : styles.night]}>
    <View style={[styles.heading, reverse]}>
      <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.headingText, { color: ink }]}>
        {title || t.practice}
      </Text>
      {!line && <Text style={[textStyle('labelSm', language), { color: secondary }]}>{t.active(activeDays)}</Text>}
    </View>
    <View accessibilityRole="radiogroup" accessibilityLabel={t.practice}
      style={[styles.metrics, reverse, compact && styles.stack]}>
      {METRICS.map((key) => {
        const active = key === metric;
        const amount = key === 'minutes' && practice.duration > 0 && practice.duration < 60000 ? '<1' : practice[key];
        return <Pressable key={key} testID={`metric-${key}`} accessibilityRole="radio" accessibilityState={{ selected: active }}
          accessibilityLabel={`${t[key]} ${amount}`} onPress={() => setMetric(key)}
          style={({ pressed }) => [styles.metric, compact ? [styles.inline, reverse] : styles.column,
            { borderBottomColor: active ? highlight : divider }, pressed && styles.dim]}>
          <Text style={[textStyle('headlineMd'), styles.value, { color: active ? highlight : ink }]}>{amount}</Text>
          <Text style={[textStyle('label', language), styles.label, { color: active ? highlight : secondary }]}>{t[key]}</Text>
        </Pressable>;
      })}
    </View>
    <TrendPlot daily={daily} metric={metric} language={language} line={line} selected={selected}
      onSelect={select} empty={!sessions} />
    {sessions ? <View style={[styles.inspector, reverse, { borderTopColor: divider }]}>
      <DayButton previous line={line} language={language} disabled={selected === 0} onPress={() => select(selected - 1)} />
      <Text testID="practice-point" accessibilityLiveRegion="polite"
        style={[textStyle('label', language), styles.point, { color: ink }]}>{current}</Text>
      <DayButton line={line} language={language} disabled={selected === daily.length - 1} onPress={() => select(selected + 1)} />
    </View> : <Text style={[textStyle('label', language), styles.empty, { color: secondary }]}>{t.noPractice}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.bubble, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: 6, gap: 12 },
  night: { backgroundColor: colors.chartNight },
  paper: { backgroundColor: colors.card, borderColor: colors.portalLine, borderWidth: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  headingText: { flexGrow: 1, flexShrink: 1 },
  metrics: { flexDirection: 'row' },
  reverse: { flexDirection: 'row-reverse' },
  stack: { flexDirection: 'column' },
  metric: { minHeight: touch.parent, alignItems: 'center', borderBottomWidth: 2 },
  column: { flex: 1, justifyContent: 'center', paddingBottom: 10 },
  inline: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.sm },
  value: { flexShrink: 1, fontVariant: ['tabular-nums'] },
  label: { flexShrink: 1, textAlign: 'center' },
  inspector: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1 },
  dim: { opacity: 0.38 },
  arrow: { width: touch.parent, height: touch.parent, alignItems: 'center', justifyContent: 'center' },
  point: { flex: 1, textAlign: 'center' },
  empty: { textAlign: 'center', paddingBottom: spacing.md },
});
