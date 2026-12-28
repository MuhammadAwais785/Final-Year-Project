import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, textStyle } from '../../../theme';
import { checkMetrics } from './checkMetrics';
import { CHECK_TEXT } from './checkText';

const percent = (value) => value == null ? '—' : (value * 100).toFixed(1) + '%';
export const milliseconds = (value) => value == null ? '—' : Math.round(value) + ' ms';

function Measures({ language, values }) {
  return <View style={styles.group}>
    {values.map(([name, value]) => <View key={name} style={[styles.row, language === 'ur' && styles.flip]}>
      <Text style={[textStyle('label', language), styles.name]}>{name}</Text>
      <Text style={[textStyle('label', 'en'), styles.value]}>{value}</Text>
    </View>)}
  </View>;
}

export default function CheckResults({ language, rows }) {
  const t = CHECK_TEXT[language];
  const m = checkMetrics(rows);
  const time = m.timing;
  const note = [textStyle('body', language), styles.note];
  return <>
    <Text style={note}>{t.caution}</Text>
    <Measures language={language} values={[
      [t.totals, m.spoken], [t.skipped, m.skipped], [t.inconclusive, m.unclear],
      [t.missedVoice, m.missedVoice], [t.silentAccepts, m.silentAccepts + ' / ' + m.silence],
      [t.targetRate, m.tp + ' / ' + m.targets + ' · ' + percent(m.targetRate)],
      [t.coverage, m.decided + ' / ' + m.spoken + ' · ' + percent(m.coverage)],
    ]} />
    <Text style={note}>{t.decided}</Text>
    <Measures language={language} values={[
      ['TP / FP / FN / TN', [m.tp, m.fp, m.fn, m.tn].join(' / ')],
      [t.accuracy, percent(m.accuracy)], [t.precision, percent(m.precision)],
      [t.recall, percent(m.recall)], ['F1', percent(m.f1)], [t.specificity, percent(m.specificity)],
    ]} />
    <Text style={note}>{t.delayInfo}</Text>
    <Measures language={language} values={[
      [t.timed, time.count + ' / ' + m.spoken],
      [t.median, milliseconds(time.median)], ['P95', milliseconds(time.p95)], [t.max, milliseconds(time.max)],
      ['< 100 ms', time.ideal], ['PER-1 ≤ 1 s', time.per1], ['FR-13 ≤ 3 s', time.fr13],
    ]} />
  </>;
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm, padding: spacing.md, backgroundColor: colors.authSurface, borderRadius: radius.input },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between' },
  flip: { flexDirection: 'row-reverse' },
  name: { color: colors.welcomeBody, flexShrink: 1 },
  value: { color: colors.brandInk },
  note: { color: colors.welcomeBody },
});
