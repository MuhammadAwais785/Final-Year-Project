import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { open } from 'react-native-blob-util';
import { cacheReport } from './reportCache';
import { exportReport, fetchReportSummary } from '../../api/reports';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentIcon from '../../components/ParentIcon';
import ParentPage, { ParentCard, ParentIntro } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import AnswerChart from '../m09_dashboard/AnswerChart';
import PracticeChart from '../m09_dashboard/PracticeChart';
import { ProgressHeading } from '../m09_dashboard/ProgressSummary';
import { CurrentGoals, ProgressStatus } from '../m09_dashboard/ProgressSections';
import { useProgressRecords } from '../m09_dashboard/useDashboardStats';
import { buildWeeklyReport, formatWeeklyReportText } from './weeklyReport';

const PERIOD_DAYS = {
  '7d': 7,
  '14d': 14,
  '30d': 30,
};

const REPORT_TEXT = {
  en: {
    title: 'Weekly Report',
    noChild: 'Select or add a child profile to view the weekly report.',
    periodLabel: 'Report Period',
    periods: {
      '7d': '7 days',
      '14d': '14 days',
      '30d': '30 days',
    },
    summaryTitle: (days) => `Last ${days} Days Summary`,
    stars: 'Stars earned',
    goalsTitle: 'Current goals',
    sharing: 'Preparing summary…',
    shareFailed: 'Could not open the share menu. Please try again.',
    pdfFailed: 'Could not open the PDF. Check your connection and PDF viewer, then try again.',
    share: 'Share Summary',
    exportPdf: 'Generate PDF Report',
    exporting: 'Generating PDF…',
    pdfSuccess: (kb) => `PDF report ready from server (${kb} KB).`,
    pdfOffline: 'Connect to the internet to generate a PDF.',
    disclaimer: 'This report shows practice progress only — it is not a medical diagnosis.',
  },
  ur: {
    title: 'ہفتہ وار رپورٹ',
    noChild: 'ہفتہ وار رپورٹ دیکھنے کے لیے بچے کا پروفائل منتخب یا شامل کریں۔',
    periodLabel: 'رپورٹ کا دورانیہ',
    periods: {
      '7d': '7 دن',
      '14d': '14 دن',
      '30d': '30 دن',
    },
    summaryTitle: (days) => `پچھلے ${days} دنوں کا خلاصہ`,
    stars: 'حاصل کردہ ستارے',
    goalsTitle: 'موجودہ اہداف',
    sharing: 'خلاصہ تیار ہو رہا ہے…',
    shareFailed: 'شیئر کرنے کا مینو نہیں کھل سکا۔ دوبارہ کوشش کریں۔',
    pdfFailed: 'رپورٹ نہیں کھل سکی۔ انٹرنیٹ اور پی ڈی ایف ریڈر چیک کر کے دوبارہ کوشش کریں۔',
    share: 'رپورٹ شیئر کریں',
    exportPdf: 'پی ڈی ایف رپورٹ بنائیں',
    exporting: 'تیار ہو رہی ہے…',
    pdfSuccess: (kb) => `سرور سے پی ڈی ایف رپورٹ تیار ہو گئی (${kb} کلو بائٹ)۔`,
    pdfOffline: 'پی ڈی ایف رپورٹ بنانے کے لیے انٹرنیٹ ضروری ہے۔',
    disclaimer: 'یہ خلاصہ صرف مشق کی پیش رفت دکھاتا ہے — یہ طبی تشخیص نہیں ہے۔',
  },
};

function PeriodPicker({ period, onChange, language, disabled }) {
  const t = REPORT_TEXT[language];
  const { width, fontScale } = useWindowDimensions();
  const stack = width / fontScale < 280;
  return <View accessibilityRole="radiogroup" accessibilityLabel={t.periodLabel}
    style={[styles.periods, language === 'ur' && styles.flip, stack && styles.stack]}>
    {Object.keys(PERIOD_DAYS).map((key) => {
      const active = period === key;
      return <Pressable key={key} testID={`option-${key}`} accessibilityRole="radio" accessibilityLabel={t.periods[key]}
        disabled={disabled} accessibilityState={{ selected: active, disabled }} onPress={() => { if (!active) onChange(key); }}
        style={({ pressed }) => [styles.period, !stack && styles.equal, active && styles.selected, (pressed || disabled) && styles.dim]}>
        <Text style={[textStyle('label', language), styles.periodLabel, active && styles.selectedLabel]}>{t.periods[key]}</Text>
      </Pressable>;
    })}
  </View>;
}

export default function ReportsScreen({ childId, onBack, language: languageProp, offline = false }) {
  const language = useScreenLanguage(languageProp);
  const t = REPORT_TEXT[language];
  const { child } = useChildProfile();
  const activeId = childId ?? child?._id;
  return <ParentPage title={t.title} onBack={onBack} language={language}>
    {activeId
      ? <ChildReport key={activeId} activeId={activeId} child={activeId === child?._id ? child : null}
        language={language} offline={offline} />
      : <ParentIntro icon="child" language={language} description={t.noChild} />}
  </ParentPage>;
}

function ChildReport({ activeId, child, language, offline }) {
  const t = REPORT_TEXT[language];
  const { phase, records, retry } = useProgressRecords(activeId, offline);
  const [period, setPeriod] = useState('7d');
  const report = useMemo(() => records && buildWeeklyReport({
    ...records, child, periodDays: PERIOD_DAYS[period],
  }), [child, records, period]);
  const [sharing, setSharing] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const [exportStatus, setExportStatus] = useState(null);
  const [exporting, setExporting] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // A late report response must never open a viewer or share sheet over the PIN screen.
  const canPresent = () => mounted.current && AppState.currentState !== 'background';

  const shareReport = async () => {
    if (!report || sharing) return;
    setSharing(true);
    setShareFailed(false);
    let message = formatWeeklyReportText(report, language);
    if (!offline) {
      try {
        const res = await fetchReportSummary(activeId, {
          period, lang: language, tzOffsetMinutes: -new Date().getTimezoneOffset(),
        });
        if (res?.data?.formattedText) message = res.data.formattedText;
      } catch {
        // The same period is available locally when the summary cannot be fetched.
      }
    }
    try {
      if (canPresent()) await Share.share({ message });
    } catch {
      if (canPresent()) setShareFailed(true);
    } finally {
      if (mounted.current) setSharing(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeId || exporting) return;
    setExporting(true);
    setExportStatus(null);
    try {
      const res = await exportReport(activeId, {
        period,
        format: 'pdf',
        lang: language,
        tzOffsetMinutes: -new Date().getTimezoneOffset(),
      });
      if (!canPresent()) return;
      const bytes = res?.data?.byteLength ?? res?.data?.length ?? 0;
      if (!res?.data || bytes === 0) {
        throw new Error('Empty PDF response');
      }
      const kb = Math.max(1, Math.round(bytes / 1024));

      const savedPath = await cacheReport(activeId, period, res.data);
      if (!canPresent()) return;
      try {
        await open.file(savedPath, { mime: 'application/pdf' });
      } catch {
        if (!canPresent()) return;
        await open.chooser(savedPath, { mime: 'application/pdf', title: t.exportPdf });
      }
      if (mounted.current) setExportStatus({ ok: true, text: t.pdfSuccess(kb) });
    } catch {
      if (canPresent()) setExportStatus({ ok: false, text: t.pdfFailed });
    } finally {
      if (mounted.current) setExporting(false);
    }
  };

  return <>
    {report && <ProgressHeading name={child?.name} practice={report.practice} language={language}
      stars={report.starsEarned} starLabel={t.stars} />}
    <PeriodPicker period={period} disabled={sharing || exporting} language={language}
      onChange={(next) => { setPeriod(next); setExportStatus(null); setShareFailed(false); }} />
    <ProgressStatus phase={phase} language={language} retry={retry} />
    {report && <>
      <PracticeChart line practice={report.practice} language={language} title={t.summaryTitle(report.periodDays)} />
      <AnswerChart key={period} practice={report.practice} clarity={report.clarity} language={language} breakdown />
      <Text style={[textStyle('label', language), styles.muted]}>
        {language === 'ur' ? 'نئے الفاظ' : 'New words'} · {report.newWords}
      </Text>
      <CurrentGoals items={report.goalProgress} title={t.goalsTitle} language={language} />
      <ParentCard>
        <ActionButton testID="export-pdf" variant="brand" title={exporting ? t.exporting : t.exportPdf}
          leading={<ParentIcon name="download" color={colors.card} />} disabled={exporting || offline}
          language={language} onPress={handleExportPdf} />
        {offline && <Text style={[textStyle('label', language), styles.muted]}>{t.pdfOffline}</Text>}
        {exportStatus && <Text testID="pdf-export-status" accessibilityLiveRegion="polite"
          style={[textStyle('label', language), exportStatus.ok ? styles.success : styles.error]}>{exportStatus.text}</Text>}
        <ActionButton testID="share-report" title={sharing ? t.sharing : t.share} variant="soft" disabled={sharing}
          leading={<ParentIcon name="share" />} language={language} onPress={shareReport} />
        <FieldError language={language}>{shareFailed && t.shareFailed}</FieldError>
        <Text style={[textStyle('labelSm', language), styles.muted]}>{t.disclaimer}</Text>
      </ParentCard>
    </>}
  </>;
}

const styles = StyleSheet.create({
  periods: { flexDirection: 'row', borderRadius: radius.input, padding: spacing.xs, backgroundColor: colors.chartTrack },
  flip: { flexDirection: 'row-reverse' },
  stack: { flexDirection: 'column' },
  period: { minHeight: touch.parent, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  equal: { flex: 1 },
  selected: { backgroundColor: colors.brand },
  periodLabel: { color: colors.welcomeBody, textAlign: 'center' },
  selectedLabel: { color: colors.onPrimary },
  dim: { opacity: 0.55 },
  muted: { color: colors.welcomeBody },
  success: { color: colors.success },
  error: { color: colors.error },
});
