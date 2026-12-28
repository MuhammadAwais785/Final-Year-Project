import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { DASHBOARD_TEXT } from './dashboardText';
import { accuracy } from './practiceStats';
import { formatAccuracy } from '../../../../backend/src/shared/speechScoring';
import { PRACTICE_TEXT } from './practiceText';
import ClarityDetails from './ClarityDetails';

// Reveal a rotating semicircle through each half of the circular track.
function Ring({ percent, size }) {
  const half = size / 2;
  const angle = (percent ?? 0) * 3.6;
  const side = { width: half, height: size };
  return <View style={[styles.ring, { width: size, height: size, borderRadius: half }]}>
    {[0, 1].map((index) => {
      const degrees = index === 0 ? Math.min(angle, 180) : Math.max(angle - 180, 0);
      if (degrees === 0) return null;
      const offset = index === 0 ? half : 0;
      return <View key={index} style={[side, styles.mask, { left: offset }]}>
        <View style={[styles.disc, { width: size, height: size, left: -offset,
          transform: [{ rotate: `${degrees + index * 180}deg` }] }]}>
          <View style={[side, styles.arc]} />
        </View>
      </View>;
    })}
    <View style={[styles.center, { borderRadius: half }]}>
      <Text maxFontSizeMultiplier={1.3} testID="accuracy-percent"
        style={[textStyle('headlineSm'), styles.ink]}>{percent == null ? '—' : `${percent}%`}</Text>
    </View>
  </View>;
}

function Legend({ label, value, language, color }) {
  return <View style={[styles.row, language === 'ur' && styles.reverse]}>
    <View style={[styles.key, { backgroundColor: color }]} />
    <Text style={[textStyle('label', language), styles.label, styles.body]}>{label}</Text>
    <Text style={[textStyle('labelLg'), styles.ink]}>{value}</Text>
  </View>;
}

function GameRows({ games, language }) {
  const t = PRACTICE_TEXT[language];
  const flip = language === 'ur' && styles.reverse;
  return <View style={styles.breakdown}>
    <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.ink]}>{t.gameBreakdown}</Text>
    {games.map((game) => {
      const percent = accuracy(game);
      const label = DASHBOARD_TEXT[language].activities[game.activity];
      const value = percent == null ? t.notPlayed : formatAccuracy(game);
      return <View key={game.activity} accessible accessibilityLabel={`${label} ${value}`} style={styles.game}>
        <View style={[styles.row, styles.wrap, flip]}>
          <Text style={[textStyle('label', language), styles.ink]}>{label}</Text>
          <Text style={[textStyle('label', percent == null ? language : 'en'), styles.body]}>{value}</Text>
        </View>
        <View style={[styles.track, flip]}>
          {percent != null && <View style={[styles.arc, styles.fill, { width: `${percent}%` }]} />}
        </View>
      </View>;
    })}
  </View>;
}

export default function AnswerChart({ practice, clarity, language, breakdown = false }) {
  const { width, fontScale } = useWindowDimensions();
  const t = PRACTICE_TEXT[language];
  const percent = accuracy(practice);
  const compact = width / fontScale < 350 || language === 'ur';
  const flip = language === 'ur' && styles.reverse;
  const size = fontScale > 1.1 ? 122 : 104;
  return <ParentCard testID="answer-chart">
    <View style={[styles.row, styles.wrap, flip]}>
      <Text accessibilityRole="header" style={[textStyle('labelLg', language), styles.ink]}>{t.accuracy}</Text>
      {percent != null && <Text style={[textStyle('label', language), styles.body]}>{t.answers(practice.scored)}</Text>}
    </View>
    <View style={[styles.graph, flip, compact && styles.stack]}>
      <View accessible accessibilityRole="image" accessibilityLabel={percent == null ? t.noAnswers : `${t.accuracy} ${percent}%`}>
        <Ring percent={percent} size={size} />
      </View>
      <View style={[styles.legend, compact && styles.full]}>
        {percent == null
          ? <Text style={[textStyle('label', language), styles.body]}>{t.noAnswers}</Text>
          : <>
            <Legend label={t.matched} value={practice.matched} language={language} color={colors.chartTeal} />
            <Legend label={t.other} value={practice.scored - practice.matched} language={language} color={colors.chartRest} />
          </>}
      </View>
    </View>
    {percent != null &&
      <Text style={[textStyle('label', language), styles.ink]}>{t.independent(practice.independent)}</Text>}
    {practice.partialMatches > 0 &&
      <Text style={[textStyle('label', language), styles.body]}>{t.close(practice.partialMatches)}</Text>}
    {practice.practiced > practice.scored &&
      <Text style={[textStyle('label', language), styles.body]}>{t.excluded(practice.practiced - practice.scored)}</Text>}
    {breakdown && percent != null && <GameRows games={practice.games} language={language} />}
    <ClarityDetails rows={clarity} language={language} />
  </ParentCard>;
}

const styles = StyleSheet.create({
  graph: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexWrap: 'wrap', justifyContent: 'space-between' },
  reverse: { flexDirection: 'row-reverse' },
  stack: { flexDirection: 'column' },
  ring: { overflow: 'hidden', backgroundColor: colors.chartRest },
  mask: { position: 'absolute', overflow: 'hidden' },
  disc: { position: 'absolute' },
  arc: { backgroundColor: colors.chartTeal },
  center: { position: 'absolute', left: 11, right: 11, top: 11, bottom: 11, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  ink: { color: colors.brandInk },
  body: { color: colors.welcomeBody },
  legend: { flex: 1, gap: spacing.sm },
  full: { width: '100%', flex: 0 },
  label: { flex: 1 },
  key: { width: 10, height: 10, borderRadius: 5 },
  breakdown: { borderTopWidth: 1, borderTopColor: colors.portalLine, paddingTop: spacing.md, gap: spacing.md },
  game: { gap: spacing.sm },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.chartTrack, flexDirection: 'row' },
  fill: { borderRadius: radius.pill },
});
