import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DAY_MS } from '../../../../backend/src/shared/goalPolicy';
import { EMOTIONS, moodTimeline } from '../../../../backend/src/shared/moodPolicy';
import ActionButton from '../../components/ActionButton';
import { ParentCard } from '../../components/ParentPage';
import { colors, spacing } from '../../theme';
import { Caption, duration, ExpandRow, Pages, RangeFilter, stamp } from './InsightControls';
import { DASHBOARD_TEXT } from './dashboardText';
import { INSIGHTS, gameLabels } from './insightText';

const palette = { happy: colors.chartTeal, confused: colors.portalGold, frustrated: '#BE6174' };

function Distribution({ shares, language }) {
  const t = INSIGHTS[language];
  const reverse = language === 'ur' && styles.reverse;
  return <View style={styles.group}>
    <View style={[styles.strip, reverse]}>
      {EMOTIONS.map((name) => <View key={name} style={{ width: shares[name] + '%', backgroundColor: palette[name] }} />)}
    </View>
    <View style={[styles.labels, reverse]}>
      {EMOTIONS.map((name) => <View key={name} style={[styles.label, reverse]}>
        <View style={[styles.dot, { backgroundColor: palette[name] }]} />
        <Caption language={language}>{t[name]} {shares[name]}%</Caption>
      </View>)}
    </View>
  </View>;
}

export default function MoodInsights({ stats, allowed, language, onOpenConsent }) {
  const [days, setDays] = useState(30);
  const t = INSIGHTS[language];
  const games = gameLabels(language);
  const data = useMemo(() => allowed ? moodTimeline({
    childId: stats.childId, history: stats.history, playRewards: stats.receipts,
    summaries: stats.summaries, breaks: stats.breakHistory,
    start: days ? stats.now - days * DAY_MS : 0, end: stats.now,
  }) : null, [allowed, stats, days]);
  return <>
    <ParentCard icon="heart" title={t.map} iconBackground={colors.welcomeMint} language={language}>
      {allowed && <RangeFilter {...{ days, setDays, language }} />}
      {data?.shares ? <>
        <Distribution shares={data.shares} language={language} />
        <Caption language={language}>{t.legend}</Caption>
        <Caption strong language={language}>{t.monitored(data.monitored, data.rows.length)}</Caption>
      </> : <>
        <Caption language={language}>{allowed ? t.noMood : t.disabled}</Caption>
        {onOpenConsent && <ActionButton variant="soft" title={t.permissions} language={language} onPress={onOpenConsent} />}
      </>}
      <Caption language={language}>{DASHBOARD_TEXT[language].disclaimer}</Caption>
    </ParentCard>
    {!!(data?.shares || data?.rows.some((row) => row.elevated)) && <ParentCard icon="time" title={t.timeline} language={language}>
      <Caption language={language} strong>{t.breaks(data.breaks)}</Caption>
      <Pages key={days} items={data.rows} language={language} render={(row) =>
        <ExpandRow key={row.id} language={language} highlight={row.elevated}
          title={[games[row.game], row.elevated && t.stress, row.alert && t.alert].filter(Boolean).join(' · ')}
          subtitle={stamp(row.at, language) + ' · ' + duration(row.duration, language)}
          preview={row.shares ? <Distribution shares={row.shares} language={language} />
            : <Caption language={language}>{t.unavailable}</Caption>}>
          <Caption language={language}>{t.breaks(row.breaks)} · {row.alert ? t.alert : t.noAlert}</Caption>
        </ExpandRow>} />
    </ParentCard>}
  </>;
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  strip: { flexDirection: 'row', borderRadius: 8, height: 16, overflow: 'hidden' },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  label: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  reverse: { flexDirection: 'row-reverse' },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
