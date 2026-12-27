import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { RULES } from '../../../../backend/src/shared/levelProgress';
import { DASHBOARD_TEXT } from './dashboardText';
import { shortDate } from './practiceText';
import { Detail } from './ProgressSections';

const accuracy = Math.round(RULES.ACCURACY * 100);
const TEXT = {
  en: {
    rule: `Each target needs ${RULES.MIN_MATCHES} independent matches and at least ${accuracy}% accuracy over its last ${RULES.WORD_WINDOW} scored rounds. Finish with ${RULES.STREAK} correct answers in a row.`,
    progress: (n, total) => `${n} of ${total} targets mastered`,
    streak: (n) => `${n} / ${RULES.STREAK} in a row`,
    evidence: `A full round needs ${RULES.MIN_SCORED} different targets with scores. Only the first clear answer counts. Correct answers need a score of ${RULES.MIN_SCORE} or more without a hint or help.`,
    more: 'Practice details', less: 'Hide details',
    pending: 'Still practising', changes: 'Recent level changes',
    unlocked: 'New level', easier: 'Easier practice', return: 'Back to a higher level',
    mastered: 'Top level mastered', review: 'Try these together or review your learning goals.',
  },
  ur: {
    rule: `ہر لفظ کے آخری ${RULES.WORD_WINDOW} جانچے گئے راؤنڈ میں کم از کم ${RULES.MIN_MATCHES} بار بغیر مدد کے درست جواب اور ${accuracy}٪ درستگی درکار ہے۔ آخر میں لگاتار ${RULES.STREAK} درست جواب دیں۔`,
    progress: (n, total) => `${total} میں سے ${n} سیکھ لیے`,
    streak: (n) => `لگاتار ${RULES.STREAK} میں سے ${n} درست`,
    evidence: `مکمل راؤنڈ میں کم از کم ${RULES.MIN_SCORED} الگ سوالوں کا اسکور ضروری ہے۔ صرف پہلا واضح جواب گنا جاتا ہے۔ درست جواب کے لیے بغیر مدد یا اشارے کے کم از کم ${RULES.MIN_SCORE} اسکور درکار ہے۔`,
    more: 'مشق کی تفصیل', less: 'تفصیل چھپائیں',
    pending: 'مزید مشق کے لیے', changes: 'لیول میں حالیہ تبدیلیاں',
    unlocked: 'نیا لیول', easier: 'آسان مشق', return: 'دوبارہ اگلے لیول پر',
    mastered: 'آخری لیول مکمل', review: 'ساتھ مشق کریں یا سیکھنے کے اہداف پر دوبارہ نظر ڈالیں۔',
  },
};

function GameLevel({ entry, language, promptName }) {
  const [expanded, setExpanded] = useState(false);
  const { activity, level, unlocked, mastered, total, streak, pending, lastEvaluation, changes } = entry;
  const labels = DASHBOARD_TEXT[language];
  const t = TEXT[language];
  const note = [textStyle('labelSm', language), styles.note];
  const rtl = language === 'ur';
  const title = labels.activities[activity] || activity;
  return <View style={styles.group}>
    <Detail language={language} label={title} value={labels.levelRow(level, unlocked)} />
    {total > 0 && <>
      <View style={[styles.track, rtl && styles.rtl]} accessible accessibilityRole="progressbar"
        accessibilityLabel={title} accessibilityValue={{ now: mastered, min: 0, max: total }}>
        <View style={[styles.bar, { width: `${100 * mastered / total}%` }]} />
      </View>
      <Text style={note}>{t.progress(mastered, total)} · {t.streak(streak)}</Text>
      {lastEvaluation?.reason === 'review' && <Text style={note}>{t.review}</Text>}
      {expanded && <>
        <Text style={note}>{t.evidence}</Text>
        {pending.length > 0 && <>
          <Text style={[textStyle('label', language), styles.heading]}>{t.pending}</Text>
          <Text style={note}>{pending.map((id) => promptName(id, language)).join(rtl ? '، ' : ', ')}</Text>
        </>}
        {changes.length > 0 && <Text style={[textStyle('label', language), styles.heading]}>{t.changes}</Text>}
        {changes.slice().reverse().map(({ at, from, to, reason }, index) =>
          <Detail key={`${at}-${index}`} language={language} label={shortDate(at, language)}
            value={from === to ? t[reason] : `${t[reason]} · ${from} ${rtl ? '←' : '→'} ${to}`} />)}
      </>}
      <ActionButton variant="quiet" testID={`level-details-${activity}`} language={language}
        title={expanded ? t.less : t.more} onPress={() => setExpanded((value) => !value)} />
    </>}
  </View>;
}

export default function GameLevels({ entries, language, promptName }) {
  return <ParentCard icon="game" iconBackground={colors.portalLilac} iconColor={colors.portalViolet}
    title={DASHBOARD_TEXT[language].levelsHeading} language={language}>
    <Text style={[textStyle('labelSm', language), styles.note]}>{TEXT[language].rule}</Text>
    {entries.map((entry) => <GameLevel key={entry.activity} entry={entry} language={language} promptName={promptName} />)}
  </ParentCard>;
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  note: { color: colors.welcomeBody },
  heading: { color: colors.brandInk },
  track: { height: 8, backgroundColor: colors.authSurface, borderRadius: radius.pill },
  rtl: { alignItems: 'flex-end' },
  bar: { height: 8, backgroundColor: colors.chartTeal, borderRadius: radius.pill },
});
