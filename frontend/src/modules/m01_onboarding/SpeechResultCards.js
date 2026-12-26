import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { SPEECH_TEXT } from './speechScreeningText';
import { GOALS_TEXT } from './goalsText';
import { objectItem } from '../m03_games/objectNamingContent';
import { soundItem } from '../m03_games/soundContent';

function ScoreRow({ title, item, language }) {
  const { named, attempted, score } = item;
  const flip = language === 'ur' && styles.reverse;
  return <View style={styles.group}>
    <View style={[styles.row, flip]}>
      <Text style={[textStyle('label', language), styles.title]}>{title}</Text>
      <Text style={[textStyle('label'), styles.ink]}>{score == null ? '—' : `${named} / ${attempted}   ·   ${score}%`}</Text>
    </View>
    {score != null && <View style={[styles.track, flip]} accessible accessibilityRole="progressbar"
      accessibilityLabel={title} accessibilityValue={{ min: 0, max: 100, now: score }}>
      <View style={[styles.fill, { width: `${score}%` }]} />
    </View>}
  </View>;
}

export default function SpeechResultCards({ result, language }) {
  const t = SPEECH_TEXT[language];
  const topics = GOALS_TEXT[language].skillChips;
  const metrics = [
    [t.clarity, result.clarity == null ? null : `${result.clarity}%`],
    [t.response, result.responseMs == null ? null : t.seconds((result.responseMs / 1000).toFixed(1))],
  ];
  const practice = [[t.words, result.practiceWords, objectItem], [t.sounds, result.practiceSounds, soundItem]];

  return <>
    <ParentCard icon="chart" title={t.summary} language={language} testID="screening-sections">
      {result.sections.map((item) => <ScoreRow key={item.section} title={t[item.section]} item={item} language={language} />)}
      {metrics.map(([label, value]) => value && <View key={label} style={[styles.row, language === 'ur' && styles.reverse]}>
        <Text style={[textStyle('label', language), styles.title]}>{label}</Text>
        <Text style={[textStyle('labelLg', language), styles.value]}>{value}</Text>
      </View>)}
      <Text style={[textStyle('labelSm', language), styles.body]}>{t.note}</Text>
    </ParentCard>
    <ParentCard icon="target" title={t.map} language={language} testID="speech-map"
      iconBackground={colors.portalLilac} iconColor={colors.portalViolet}>
      {result.areas.map((area) => <ScoreRow key={area.skill} title={topics[area.skill]} item={area} language={language} />)}
      {practice.map(([label, ids, lookup]) => ids.length ? <View key={label} style={styles.review}>
        <Text style={[textStyle('label', language), styles.body]}>{label}</Text>
        <Text style={[textStyle('labelLg', result.language), styles.ink]}>
          {ids.map((id) => lookup(id)[result.language].word).join(result.language === 'ur' ? '، ' : ', ')}
        </Text>
      </View> : null)}
      {!result.notYet && <Text style={[textStyle('label', language), styles.body]}>
        {result.attempted ? t.ready : t.noData}
      </Text>}
    </ParentCard>
  </>;
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  reverse: { flexDirection: 'row-reverse' },
  title: { color: colors.brandInk, flexGrow: 1, flexBasis: 120 },
  ink: { color: colors.brandInk },
  value: { color: colors.brand },
  body: { color: colors.welcomeBody },
  track: { height: 8, backgroundColor: colors.chartTrack, borderRadius: radius.pill, flexDirection: 'row' },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.chartTeal },
  review: { gap: spacing.xs, backgroundColor: colors.portalLilac, padding: 12, borderRadius: radius.input },
});
