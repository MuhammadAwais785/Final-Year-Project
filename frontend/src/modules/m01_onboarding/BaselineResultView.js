import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { ParentCard, ParentIntro } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { nextScreeningAt } from './baseline';
import BaselineComparison from './BaselineComparison';
import { RESULT_TEXT } from './baselineResultText';
import { compareBaselines, summariseBaseline } from './baselineAnalysis';
import { BASELINE_TEXT, formatDate } from './baselineText';
import { GOALS_TEXT } from './goalsText';
import { SPEECH_TEXT } from './speechScreeningText';
import SpeechResultCards from './SpeechResultCards';

function LatestResult({ result, language, name }) {
  const t = RESULT_TEXT[language];
  const rtl = language === 'ur';
  const script = /[\u0600-\u06ff]/.test(name) ? 'ur' : 'en';
  const { named, attempted, notYet, skipped, score } = result;
  const speech = result.sections && SPEECH_TEXT[language];
  const counts = speech
    ? [[speech.correct, named], [speech.needsPractice, notYet], [speech.unclear, result.unclear], [t.skipped, skipped]]
    : [[t.named, named], [t.notYet, notYet], [t.skipped, skipped]];
  const description = speech ? (attempted ? speech.total(named, attempted) : speech.noData)
    : !result.responses.length ? t.missing : attempted ? t.score(named, attempted) : t.noAnswers;
  return <View style={styles.summary}>
    <View style={[styles.row, rtl && styles.reverse]}>
      <ParentIcon name="clipboard" color={colors.brand} background={colors.card} />
      <View style={styles.copy}>
        {!!name && <Text style={[textStyle('labelLg', script), styles.white, rtl ? styles.right : styles.left]}>{name}</Text>}
        <Text style={[textStyle('label', language), styles.light]}>{formatDate(result.date, language)}</Text>
      </View>
    </View>
    <View style={styles.score}>
      <Text testID="baseline-score" accessibilityLiveRegion="polite"
        style={[textStyle(score == null ? 'headlineSm' : 'display', language), styles.white]}>
        {score == null ? t.noScore : `${score}%`}
      </Text>
      <Text style={[textStyle('body', language), styles.white]}>
        {description}
      </Text>
    </View>
    {!!result.responses.length && <View style={[styles.counts, rtl && styles.reverse]}>
      {counts.map(([label, value]) => <View key={label} accessible accessibilityLabel={`${label} ${value}`} style={styles.count}>
        <Text style={[textStyle('headlineSm'), styles.white]}>{value}</Text>
        <Text style={[textStyle('label', language), styles.light]}>{label}</Text>
      </View>)}
    </View>}
    {(skipped > 0 || result.unclear > 0) && <Text style={[textStyle('labelSm', language), styles.light]}>
      {speech ? speech.excluded : t.scoreHint}
    </Text>}
  </View>;
}

function ResultBreakdown({ result, language, wordLanguage, checklist }) {
  const t = RESULT_TEXT[language];
  const flip = language === 'ur' && styles.reverse;
  const speech = result.sections && SPEECH_TEXT[language];
  const labels = speech ? { said: speech.correct, incorrect: speech.needsPractice, inconclusive: speech.unclear, skipped: t.skipped }
    : { said: t.named, inconclusive: t.notYet, skipped: t.skipped };
  if (!result.responses.length) return null;
  return <>
    {!speech && result.areas.some((area) => area.attempted > 0) &&
      <ParentCard title={t.areas} icon="target" language={language}>
        {result.areas.map(({ skill, named, attempted }) => (
          <View key={skill} style={[styles.row, flip]}>
            <Text style={[textStyle('label', language), styles.copy, styles.ink]}>{GOALS_TEXT[language].skillChips[skill]}</Text>
            <Text style={[textStyle('label'), styles.ink]}>{attempted ? `${named} / ${attempted}` : '—'}</Text>
          </View>
        ))}
      </ParentCard>}
    <ParentCard title={speech ? speech.details : t.byWord} icon="bulb" iconBackground={colors.portalSun} iconColor={colors.portalGold} language={language}>
      {result.responses.map(({ taskId, attempts, result: outcome }, index) => {
        const task = checklist.tasks.find((entry) => entry.id === taskId);
        const word = task?.word?.[wordLanguage];
        return <View key={taskId} style={[styles.row, styles.wordRow, flip, index > 0 && styles.divider]}>
          <View style={styles.word}>
            {speech && <Text style={[textStyle('labelSm', language), styles.muted]}>{speech[task?.section]}</Text>}
            <Text style={[textStyle('labelLg', word ? wordLanguage : language), styles.ink, flip ? styles.right : styles.left]}>
              {word || t.picture(index + 1)}
            </Text>
            {outcome !== 'skipped' && !!attempts &&
              <Text style={[textStyle('labelSm', language), styles.muted]}>{t.attempts(attempts)}</Text>}
          </View>
          <View style={[styles.tag, outcome === 'said' && styles.success, outcome === (speech ? 'incorrect' : 'inconclusive') && styles.practice]}>
            <Text style={[textStyle('label', language), styles.ink]}>{labels[outcome]}</Text>
          </View>
        </View>;
      })}
    </ParentCard>
  </>;
}

export default function BaselineResults({ history, name, language, wordLanguage, checklist, onStart, resume, onDone, doneLabel }) {
  const t = RESULT_TEXT[language];
  const comparison = compareBaselines(history);
  const available = new Date(nextScreeningAt(history[0]));
  const time = [available.getHours(), available.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
  const next = formatDate(available, language);
  return <>
    <LatestResult result={comparison.latest} name={name} language={language} />
    {comparison.latest.sections && <SpeechResultCards result={comparison.latest} language={language} />}
    {doneLabel && onDone && <ActionButton testID="close-baseline-results" variant="brand" title={doneLabel} language={language} onPress={onDone} />}
    {onStart
      ? <ActionButton variant="brand" language={language} testID="start-baseline"
        title={resume ? t.resume : t.start} onPress={onStart} />
      : <ParentIntro icon="time" language={language} description={BASELINE_TEXT[language].blocked(next)}>
        <Text style={[textStyle('label', language), styles.ink]}>{t.availableAt(time)}</Text>
      </ParentIntro>}
    <BaselineComparison comparison={comparison} language={language} />
    <ResultBreakdown result={comparison.latest} language={language} wordLanguage={wordLanguage} checklist={checklist} />
    {history.length > 2 && <ParentCard icon="time" title={t.history} language={language}>
      {history.slice(2).map((record) => {
        const { date, score } = summariseBaseline(record);
        return <View key={record.baselineId || record.completedAt} style={[styles.row, language === 'ur' && styles.reverse]}>
          <Text style={[textStyle('label', language), styles.copy, styles.muted]}>{formatDate(date, language)}</Text>
          <Text style={[textStyle('label', language), styles.ink]}>{score == null ? t.noScore : `${score}%`}</Text>
        </View>;
      })}
    </ParentCard>}
    {!comparison.latest.sections && <Text style={[textStyle('labelSm', language), styles.muted]}>{t.note}</Text>}
    {!doneLabel && onDone && <ActionButton testID="close-baseline-results" variant="brand" title={t.done} language={language} onPress={onDone} />}
  </>;
}

const styles = StyleSheet.create({
  summary: { backgroundColor: colors.brand, borderRadius: radius.bubble, padding: spacing.screen, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  copy: { flex: 1 },
  score: { gap: spacing.xs },
  white: { color: colors.card },
  light: { color: colors.onBrandMuted },
  counts: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 12, gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.onBrandMuted },
  count: { flexGrow: 1, flexBasis: 70, alignItems: 'center', gap: spacing.xs },
  muted: { color: colors.welcomeBody },
  ink: { color: colors.brandInk },
  left: { textAlign: 'left' },
  right: { textAlign: 'right' },
  wordRow: { flexWrap: 'wrap' },
  word: { flexGrow: 1, flexBasis: 112 },
  divider: { borderTopWidth: 1, borderTopColor: colors.portalLine, paddingTop: 12 },
  tag: { backgroundColor: colors.authSurface, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  success: { backgroundColor: colors.welcomeMint },
  practice: { backgroundColor: colors.portalSun },
});
