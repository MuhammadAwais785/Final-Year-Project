import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DAY_MS } from '../../../../backend/src/shared/goalPolicy';
import { soundAccuracy, vocabularyTrend } from '../../../../backend/src/shared/learningHistory';
import { formatAccuracy } from '../../../../backend/src/shared/speechScoring';
import { ParentCard } from '../../components/ParentPage';
import { colors, spacing, textStyle } from '../../theme';
import PracticeTargets from './PracticeTargets';
import { Caption, Choices, dateLabel, Meter, PageControls, RangeFilter } from './InsightControls';
import { DASHBOARD_TEXT } from './dashboardText';
import { INSIGHTS } from './insightText';
import { PRACTICE_TEXT, shortDate } from './practiceText';
import { Detail } from './ProgressSections';

const WIDTH = 5;

function GrowthChart({ buckets, language }) {
  const t = INSIGHTS[language];
  const last = buckets.length - 1;
  const [choice, choose] = useState(null);
  const recent = buckets.reduce((at, point, i) => point.targets.length ? i : at, last);
  const selected = Math.min(last, choice ?? recent);
  const page = Math.floor(selected / WIDTH);
  const start = page * WIDTH;
  const max = buckets.reduce((high, b) => Math.max(high, b.learned), 1);
  const current = buckets[selected];
  const period = (b) => dateLabel(b.start, language) + ' – ' + dateLabel(b.end, language);
  return <>
    <Caption language={language}>{t.explore}</Caption>
    <View style={[styles.chart, language === 'ur' && styles.reverse]}>
      {buckets.slice(start, start + WIDTH).map((b, i) => {
        const active = selected === start + i;
        return <Pressable key={b.end} accessibilityRole="button" accessibilityState={{ selected: active }}
          accessibilityLabel={[period(b), t.learned, b.learned].join(' ')}
          onPress={() => choose(start + i)} style={[styles.column, active && styles.active]}>
          <Text style={[textStyle('label', language), styles.count]}>{b.learned}</Text>
          <View style={styles.well}>
            <View style={[styles.bar, { height: Math.max(2, b.learned * 80 / max) }, active && styles.accent]} />
          </View>
          <Text style={[textStyle('labelSm', language), styles.count]}>{shortDate(b.end, language)}</Text>
        </Pressable>;
      })}
    </View>
    <PageControls page={page} pages={Math.ceil(buckets.length / WIDTH)} language={language}
      onChange={(index) => choose(index * WIDTH)} />
    <Caption strong language={language}>{period(current)}</Caption>
    {current.targets.length ? <PracticeTargets key={selected} items={current.targets} language={language} />
      : <Caption language={language}>{PRACTICE_TEXT[language].noPractice}</Caption>}
  </>;
}

function SoundAccuracy({ events, now, days, language }) {
  const t = INSIGHTS[language];
  const sounds = useMemo(() => soundAccuracy(events, days ? now - days * DAY_MS : 0, now), [events, now, days]);
  return <ParentCard icon="mic" title={t.sound} language={language}>
    <Caption language={language}>{sounds.length ? t.soundNote : PRACTICE_TEXT[language].noAnswers}</Caption>
    {Object.entries(t.languages).map(([key, label]) => {
      const rows = sounds.filter((row) => row.language === key);
      return rows.length > 0 && <View key={key} style={styles.group}>
        <Caption language={language} strong>{label}</Caption>
        {rows.map((row) => <Meter key={row.sound} language={language} fraction={row.matched / row.scored}
          label={row.letters.join(' · ') + '  /' + row.sound + '/'} value={formatAccuracy(row)} />)}
      </View>;
    })}
  </ParentCard>;
}

export default function VocabularyInsights({ stats, language }) {
  const t = INSIGHTS[language];
  const labels = DASHBOARD_TEXT[language];
  const [days, setDays] = useState(30);
  const [skill, setSkill] = useState('all');
  const { now, events, activityLevels, firstLevels } = stats;
  const trend = useMemo(() => vocabularyTrend(events, { now, days, skill }), [events, now, days, skill]);
  const levels = activityLevels.filter((row) => firstLevels[row.activity]);
  return <>
    <ParentCard icon="chart" title={t.vocabulary} language={language}>
      <RangeFilter {...{ days, setDays, language }} />
      <Choices options={{ all: t.all, ...labels.skills }} value={skill} onChange={setSkill} language={language} />
      <Detail label={t.total} value={trend.total} language={language} />
      {trend.dataPoints === 0 ? <Caption language={language}>{PRACTICE_TEXT[language].noPractice}</Caption> : <>
        <Detail label={t.practiced} value={trend.practiced} language={language} />
        <Detail label={t.learned} value={trend.learned} language={language} />
        <Caption language={language}>{t.counted}</Caption>
        {trend.dataPoints < 2 && <Caption language={language}>{t.more}</Caption>}
        <GrowthChart key={days + skill} buckets={trend.dataPoints === 1
          ? trend.buckets.filter((b) => b.targets.length) : trend.buckets} language={language} />
      </>}
    </ParentCard>
    {trend.dataPoints > 0 && <ParentCard icon="bulb" title={t.review} language={language}>
      {trend.review.length ? <PracticeTargets key={days + skill} items={trend.review} language={language} />
        : <Caption language={language}>{t.clear}</Caption>}
    </ParentCard>}
    {(skill === 'all' || skill === 'sounds') && <SoundAccuracy {...{ now, days, events, language }} />}
    <ParentCard icon="target" title={t.progress} language={language}>
      {levels.length === 0 && <Caption language={language}>{t.noLevel}</Caption>}
      {levels.map(({ activity, level }) => {
        const first = firstLevels[activity];
        return <Detail key={activity} language={language}
          label={labels.activities[activity] + ' · ' + dateLabel(first.at, language)}
          value={t.levels(first.level, level)} />;
      })}
    </ParentCard>
  </>;
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', gap: 3 },
  reverse: { flexDirection: 'row-reverse' },
  column: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12 },
  active: { backgroundColor: colors.welcomeMint },
  count: { textAlign: 'center', color: colors.brandInk },
  well: { height: 84, justifyContent: 'flex-end', marginVertical: 4 },
  bar: { width: 18, backgroundColor: colors.chartTeal, borderRadius: 6 },
  accent: { backgroundColor: colors.brand },
  group: { gap: spacing.sm },
});
