import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatAccuracy } from '../../../../backend/src/shared/speechScoring';
import { ParentCard } from '../../components/ParentPage';
import ParentIcon from '../../components/ParentIcon';
import { colors, spacing } from '../../theme';
import { GOAL_TYPES } from '../m01_onboarding/goals';
import { activityStats } from './activityStats';
import { DASHBOARD_TEXT } from './dashboardText';
import { gameLabels, INSIGHTS } from './insightText';
import { Caption, Choices, dateLabel, duration, ExpandRow, Meter, Pages, RangeFilter, stamp } from './InsightControls';
import { Detail } from './ProgressSections';
import { PRACTICE_TEXT } from './practiceText';
import PracticeTargets from './PracticeTargets';

function Milestones({ badges, language }) {
  const t = INSIGHTS[language];
  const labels = DASHBOARD_TEXT[language];
  return <ParentCard icon="star" iconBackground={colors.portalSun} iconColor={colors.portalGold}
    title={t.badges} language={language}>
    {!badges.length && <Caption language={language}>{t.noBadges}</Caption>}
    <Pages items={badges} language={language} render={({ key, goal, at }) => {
      const minutes = goal.type === GOAL_TYPES.DAILY_MINUTES;
      const title = goal.plan?.title || labels.skills[goal.skill] || (minutes ? t.minutes : labels.weeklyWords);
      return <View key={key} style={[styles.badge, language === 'ur' && styles.reverse]}>
        <ParentIcon name="star" color={colors.portalGold} background={colors.portalSun} />
        <View style={styles.copy}>
          <Caption strong language={language}>{title} · {goal.target}{minutes ? ' ' + labels.minuteUnit : ''}</Caption>
          <Caption language={language}>{t.earned} · {dateLabel(at, language)}</Caption>
        </View>
      </View>;
    }} />
  </ParentCard>;
}

function Lessons({ rows, language }) {
  const t = INSIGHTS[language];
  const games = gameLabels(language);
  return <ParentCard title={t.log} icon="clipboard" language={language}>
    {!rows.length && <Caption language={language}>{t.emptyLog}</Caption>}
    <Pages items={rows} language={language} render={(row) => {
      const score = row.counts?.scored ? formatAccuracy(row.counts) : t.stars(row.stars ?? 0);
      return <ExpandRow key={row.key} language={language} title={games[row.game] + ' · ' + score}
        subtitle={stamp(row.at, language) + ' · ' + duration(row.duration, language)}>
        <Detail label={t.turns(row.turns)} value={t.stars(row.stars ?? 0)} language={language} />
        {!!row.outcomes?.length && <PracticeTargets language={language}
          items={row.outcomes.map((item) => ({ ...item, language: row.language }))} />}
      </ExpandRow>;
    }} />
  </ParentCard>;
}

export default function ActivityInsights({ stats, language }) {
  const t = INSIGHTS[language];
  const games = gameLabels(language);
  const [days, setDays] = useState(0);
  const [game, setGame] = useState('all');
  const data = useMemo(() => activityStats(stats, days, game), [stats, days, game]);
  const maximum = data.daily.reduce((high, [, time]) => Math.max(high, time || 0), 1);
  return <>
    <ParentCard title={t.minutes} icon="time" language={language}>
      <Choices language={language} options={{ all: t.all, ...games }} value={game} onChange={setGame} />
      <RangeFilter {...{ language, days, setDays }} />
      <Detail language={language} label={days ? t.days(days) : t.lifetime}
        value={duration(data.total, language)} />
      <Caption language={language}>{t.timeNote}</Caption>
      {!data.daily.length ? <Caption language={language}>{PRACTICE_TEXT[language].noPractice}</Caption> : <>
        <Caption strong language={language}>{t.byGame}</Caption>
        {data.games.map(([id, time]) => <Meter key={id} language={language} label={games[id]}
          value={duration(time, language)} fraction={time / (data.total || 1)} />)}
        <Caption strong language={language}>{t.daily}</Caption>
        <Pages key={days + game} items={data.daily} language={language} render={([day, time]) =>
          <Meter key={day} language={language} label={dateLabel(day, language)}
            value={duration(time, language)} fraction={time / maximum} />} />
      </>}
    </ParentCard>
    <Lessons key={days + game} rows={data.completed} language={language} />
    <ParentCard title={t.comparison} icon="chart" language={language}>
      {data.comparisons.map(({ span, current, before }) => {
        const max = Math.max(before, current, 1);
        return <View key={span} style={styles.period}>
          <Meter language={language} label={t.current + ' ' + t.days(span)}
            value={duration(current, language)} fraction={current / max} />
          <Meter language={language} label={t.before + ' ' + t.days(span)}
            value={duration(before, language)} fraction={before / max} />
        </View>;
      })}
    </ParentCard>
    {(!stats.historyUnavailable || stats.goalBadges.length > 0) &&
      <Milestones badges={stats.goalBadges} language={language} />}
  </>;
}

const styles = StyleSheet.create({
  period: { gap: spacing.sm },
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
  copy: { flex: 1, gap: spacing.xs },
});
