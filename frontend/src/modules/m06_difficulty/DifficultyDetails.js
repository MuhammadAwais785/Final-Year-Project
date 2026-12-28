import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { shortDate, shortTime } from '../m09_dashboard/practiceText';

const PAGE = 8;
const percent = (value) => value == null ? '—' : value + '%';

export function Metrics({ t, entry, pace }) {
  const { language } = t;
  const cells = [
    [t.accuracy, percent(entry.accuracy)],
    [t.response, entry.responseMs == null ? '—' : t.seconds(entry.responseMs)],
    [t.hints, entry.tries ? entry.hints : '—'],
    pace ? [t.pace, t[pace]] : [t.tries, entry.tries || '—'],
  ];
  return <View style={[styles.grid, language === 'ur' && styles.flip]}>
    {cells.map(([key, value]) => <View key={key} style={styles.cell} accessible>
      <Text style={[textStyle('labelSm', language), styles.body]}>{key}</Text>
      <Text style={[textStyle('labelLg', language), styles.value]}>{value}</Text>
    </View>)}
  </View>;
}

export function SkillOverview({ t, skills, onGoals }) {
  const { language } = t;
  const rtl = language === 'ur';
  return <ParentCard title={t.areas} icon="target" language={language}>
    <Text style={[textStyle('body', language), styles.body]}>{t.source}</Text>
    {skills.map(({ skill, accuracy, weak, review }) => (
      <View key={skill} style={styles.item}>
        <View style={[styles.row, rtl && styles.flip]}>
          <Text style={[textStyle('label', language), styles.value]}>{t.skills[skill]}</Text>
          <Text style={[textStyle('label', language), styles.body]}>{percent(accuracy)}</Text>
        </View>
        {accuracy != null && <View style={[styles.track, rtl && styles.alignRight]}>
          <View style={[styles.fill, { width: accuracy + '%', backgroundColor: weak ? colors.portalGold : colors.brand }]} />
        </View>}
        <Text style={[textStyle('labelSm', language), styles.body]}>
          {weak || review ? t.revisit : accuracy == null ? t.unknown : t.strength}
        </Text>
        {review && onGoals && <ActionButton testID={'review-' + skill} variant="soft" language={language}
          title={t.goals + ' · ' + t.skills[skill]} onPress={() => onGoals(skill)} />}
      </View>
    ))}
  </ParentCard>;
}

export function RoundJournal({ t, rows }) {
  const [count, setCount] = useState(PAGE);
  const { language } = t;
  const rtl = language === 'ur';
  return <ParentCard icon="time" title={t.log} language={language}>
    {!rows.length && <Text style={[textStyle('body', language), styles.body]}>{t.pending}</Text>}
    {rows.slice(0, count).map((row) => {
      const changed = row.from !== row.to;
      const level = changed ? t.level(row.from) + (rtl ? ' ← ' : ' → ') + t.level(row.to) : t.level(row.played);
      return <View key={row.clientId} style={styles.item}>
        <View style={[styles.row, rtl && styles.flip]}>
          <Text style={[textStyle('label', language), styles.value]}>{t.games[row.activity]}</Text>
          <Text style={[textStyle('labelSm', language), styles.body]}>
            {shortDate(row.at, language)} · {shortTime(row.at)}
          </Text>
        </View>
        <Text style={[textStyle('label', language), styles.body]}>{level} · {t.reasons[row.reason]}</Text>
        <Metrics t={t} entry={row} />
      </View>;
    })}
    {count < rows.length && <ActionButton language={language} variant="soft" title={t.more}
      onPress={() => setCount((n) => n + PAGE)} />}
  </ParentCard>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  cell: { flexGrow: 1, flexBasis: '44%', padding: spacing.sm, borderRadius: radius.input,
    backgroundColor: colors.portalPage, gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
  flip: { flexDirection: 'row-reverse' },
  value: { color: colors.brandInk, flexShrink: 1 },
  body: { color: colors.welcomeBody },
  item: { gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.portalLine },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.portalLine, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  alignRight: { alignItems: 'flex-end' },
});
