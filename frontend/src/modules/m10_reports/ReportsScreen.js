import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import AppLogo from '../../components/AppLogo';
import ParentIcon from '../../components/ParentIcon';
import ParentPage, { ParentCard, ParentIntro, ProfileName } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle } from '../../theme';
import { useProgressRecords } from '../m09_dashboard/useDashboardStats';
import { Caption, Choices, dateLabel } from '../m09_dashboard/InsightControls';
import { CurrentGoals, ProgressStatus } from '../m09_dashboard/ProgressSections';
import PracticeChart from '../m09_dashboard/PracticeChart';
import AnswerChart from '../m09_dashboard/AnswerChart';
import { defaultSections, prepareReport } from './reportData';
import ReportPreview, { ReportHistory, ReportNotice } from './ReportPreview';
import { REPORT_TEXT } from './reportText';
import useReportExport from './useReportExport';

function SectionPicker({ sections, update, language, allowed, onOpenConsent, disabled }) {
  const t = REPORT_TEXT[language];
  const flip = language === 'ur' && styles.flip;
  return <ParentCard title={t.sections} icon="clipboard" language={language}>
    {Object.entries(t.options).map(([key, label]) => {
      const selected = sections[key];
      const blocked = disabled || (key === 'mood' && !allowed);
      return <Pressable key={key} testID={'include-' + key} accessibilityRole="checkbox"
        accessibilityState={{ checked: selected, disabled: blocked }} disabled={blocked}
        onPress={() => update({ ...sections, [key]: !selected })}
        style={[styles.choice, flip, selected && styles.selected]}>
        <View style={[styles.check, selected && styles.checked]}>
          {selected && <ParentIcon name="check" size={16} color={colors.card} />}
        </View>
        <Text style={[styles.label, textStyle('label', language)]}>{label}</Text>
      </Pressable>;
    })}
    <Caption language={language}>{allowed ? t.mood : t.permission}</Caption>
    {!allowed && onOpenConsent && <ActionButton variant="quiet" title={t.review} language={language}
      disabled={disabled} onPress={onOpenConsent} />}
  </ParentCard>;
}

function ChildReport({ child, profiles, select, onBack, language, offline, onOpenConsent }) {
  const t = REPORT_TEXT[language];
  const [days, setDays] = useState(7);
  const [documentLanguage, setDocumentLanguage] = useState(language);
  const [sections, setSections] = useState(defaultSections);
  const clearMood = useCallback(() => setSections((prev) => prev.mood ? { ...prev, mood: false } : prev), []);
  const controller = useReportExport(child, documentLanguage, clearMood);
  const { allowed, busy, notice, create, share, file, history, edit } = controller;
  const { phase, records, retry } = useProgressRecords(child._id, offline, sections.mood && allowed, true);
  const source = useMemo(() => {
    if (!records) return null;
    try {
      return prepareReport(records, child, days);
    } catch {
      return null;
    }
  }, [child, records, days]);
  const report = source?.report;
  const incomplete = phase !== 'ready' || records?.archivePending || records?.playHistoryUnavailable || source?.incompleteTiming ||
    (sections.goals && records?.goalHistoryUnavailable);
  const blockedMood = sections.mood && (!records?.observations || phase === 'refreshing');
  const revoked = file?.mood && phase === 'ready' && !records?.observations;
  useEffect(() => { if (revoked) edit(); }, [revoked, edit]);
  const hasSection = Object.values(sections).some(Boolean);
  const valid = !!source && !source.empty;
  const flip = language === 'ur' && styles.flip;
  if (file && !revoked) return <ReportPreview language={language} controller={controller} />;
  return <ParentPage title={t.title} onBack={onBack} language={language}>
    {profiles?.length > 1 && <Choices language={language} value={child._id}
      options={Object.fromEntries(profiles.map((p) => [p._id, p.name]))}
      onChange={(id) => { if (!busy) select(profiles.find((p) => p._id === id)); }} />}
    <View style={[styles.header, flip]}>
      <AppLogo size={50} />
      <View style={styles.copy}>
        <ProfileName language={language}>{child.name}</ProfileName>
        {source && <Caption language={language}>{dateLabel(source.start, language)} – {dateLabel(report.generatedAt, language)}</Caption>}
      </View>
    </View>
    <View style={[styles.periods, flip]} accessibilityRole="radiogroup" accessibilityLabel={t.periodLabel}>
      {[7, 14, 30].map((n) =>
        <Pressable key={n} accessibilityRole="radio" accessibilityState={{ selected: days === n }}
          disabled={!!busy} testID={'option-' + n + 'd'} onPress={() => setDays(n)}
          style={[styles.period, days === n && styles.active]}>
          <Text style={[textStyle('label', language), { color: days === n ? colors.card : colors.brandInk }]}>{t.days(n)}</Text>
        </Pressable>)}
    </View>
    <ProgressStatus phase={records && !source ? 'error' : phase} language={language} retry={retry} />
    {source?.empty && <ParentIntro language={language} description={t.missing} icon="game" />}
    {source?.skipped > 0 && <Caption language={language}>{t.skipped(source.skipped)}</Caption>}
    {(valid || (sections.mood && phase === 'error')) && <SectionPicker sections={sections} update={setSections}
      language={language} allowed={allowed} disabled={!!busy} onOpenConsent={onOpenConsent} />}
    {valid && <>
      <ParentCard>
        <Caption language={language} strong>{t.outputLanguage}</Caption>
        <Choices language={language} options={{ en: 'English', ur: 'اردو' }} value={documentLanguage}
          onChange={(next) => { if (!busy) setDocumentLanguage(next); }} />
        {!hasSection && <Caption language={language}>{t.select}</Caption>}
        {sections.mood && !records?.observations && <ReportNotice notice={{ error: 'CONSENT' }} language={language} />}
        {(incomplete || source.pending) && <Caption language={language}>{t.partial}</Caption>}
        <ReportNotice notice={notice} language={language} />
        <ActionButton testID="export-pdf" variant="brand" title={busy === 'generate' ? t.working : t.generate}
          leading={<ParentIcon name="report" color={colors.card} />} language={language}
          onPress={() => create(source, sections, incomplete)} disabled={!!busy || !hasSection || blockedMood} />
        {sections.summary && sections.words && <ActionButton testID="share-report" title={t.actions.text}
          variant="soft" language={language} disabled={!!busy} onPress={() => share('text', report,
            incomplete || source.pending || source.skipped ? REPORT_TEXT[documentLanguage].partial : null)} />}
        <Caption language={language}>{t.privacy}</Caption>
      </ParentCard>
      {sections.summary && <>
        <PracticeChart line practice={report.practice} language={language} title={t.summaryTitle(days)} />
        <AnswerChart key={days} practice={report.practice} clarity={report.clarity} language={language} breakdown />
      </>}
      {sections.words && <Caption language={language} strong>{language === 'ur' ? 'نئے الفاظ' : 'New words'} · {report.newWords}</Caption>}
      {sections.goals && <CurrentGoals items={report.goalProgress} language={language} />}
    </>}
    <ReportHistory events={history} language={language} />
  </ParentPage>;
}

export default function ReportsScreen({ childId, onBack, onOpenConsent, language: preferred, offline = false }) {
  const language = useScreenLanguage(preferred);
  const { child, childrenList, setChild } = useChildProfile();
  const id = childId ?? child?._id;
  const owner = (childrenList || [child]).find((row) => id && row?._id === id);
  const t = REPORT_TEXT[language];
  if (!owner) return <ParentPage title={t.title} language={language} onBack={onBack}>
    <ParentIntro icon="child" language={language} description={t.noChild} />
  </ParentPage>;
  return <ChildReport key={id + '/' + language} profiles={!childId ? childrenList : null} select={setChild}
    child={owner} offline={offline} language={language} onBack={onBack}
    onOpenConsent={child?._id === id ? onOpenConsent : undefined} />;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md,
    borderRadius: radius.bubble, backgroundColor: colors.welcomeMint },
  copy: { flex: 1, gap: spacing.xs },
  periods: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  period: { borderRadius: radius.input, backgroundColor: colors.card, justifyContent: 'center',
    alignItems: 'center', minHeight: 48, flexBasis: 80, flexGrow: 1, paddingVertical: 6 },
  active: { backgroundColor: colors.brand },
  flip: { flexDirection: 'row-reverse' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.input, backgroundColor: colors.authSurface },
  selected: { backgroundColor: colors.portalSky },
  label: { color: colors.brandInk, flex: 1 },
  check: { width: 23, height: 23, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: colors.brand },
  checked: { backgroundColor: colors.brand },
});
