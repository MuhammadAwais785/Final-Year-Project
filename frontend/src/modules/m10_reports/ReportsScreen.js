import React, { useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { fs, open } from 'react-native-blob-util';
import { SafeAreaView } from 'react-native-safe-area-context';
import { exportReport, fetchReports, fetchReportSummary } from '../../api/reports';
import ActionButton from '../../components/ActionButton';
import OptionPicker from '../../components/OptionPicker';
import ScreenHeader from '../../components/ScreenHeader';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import { getGoals } from '../m01_onboarding/goalsStore';
import { getRewards } from '../m03_games/rewardStore';
import { getAttempts, getSessions } from '../m03_games/sessionStore';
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
    sessions: 'Sessions completed',
    minutes: 'Minutes practised',
    accuracy: 'Correct answers',
    stars: 'Stars earned',
    goalsTitle: 'Goals Status',
    noGoals: 'No goals set yet.',
    share: 'Share Summary',
    exportPdf: 'Generate PDF Report',
    exporting: 'Generating PDF…',
    pdfSuccess: (kb) => `PDF report ready from server (${kb} KB).`,
    pdfOffline: 'Internet connection is required to generate the server PDF.',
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
    sessions: 'مکمل سیشن',
    minutes: 'مشق کے منٹ',
    accuracy: 'درست جوابات',
    stars: 'حاصل کردہ ستارے',
    goalsTitle: 'اہداف کی صورتحال',
    noGoals: 'ابھی کوئی ہدف مقرر نہیں کیا گیا۔',
    share: 'رپورٹ شیئر کریں',
    exportPdf: 'پی ڈی ایف رپورٹ بنائیں',
    exporting: 'تیار ہو رہی ہے…',
    pdfSuccess: (kb) => `سرور سے پی ڈی ایف رپورٹ تیار ہو گئی (${kb} کلو بائٹ)۔`,
    pdfOffline: 'پی ڈی ایف رپورٹ بنانے کے لیے انٹرنیٹ ضروری ہے۔',
    disclaimer: 'یہ خلاصہ صرف مشق کی پیش رفت دکھاتا ہے — یہ طبی تشخیص نہیں ہے۔',
  },
};

function mergeByKey(localList, remoteList, keyOf) {
  const map = new Map();
  for (const item of remoteList || []) {
    if (item && keyOf(item)) map.set(keyOf(item), item);
  }
  for (const item of localList || []) {
    if (item && keyOf(item)) map.set(keyOf(item), item);
  }
  return Array.from(map.values());
}

/**
 * Progress summary & exportable report screen (M-10, BR-19, CON-6, UI-8).
 */
export default function ReportsScreen({ childId, onBack, language: languageProp }) {
  const language = useScreenLanguage(languageProp);
  const t = REPORT_TEXT[language];
  const { child } = useChildProfile();
  const activeId = childId ?? child?._id;

  const [period, setPeriod] = useState('7d');
  const [report, setReport] = useState(null);
  const [exportStatus, setExportStatus] = useState(null);
  const [exporting, setExporting] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // A late report response must never open a viewer or share sheet over the PIN screen.
  const canPresent = () => mounted.current && AppState.currentState !== 'background';

  useEffect(() => {
    let active = true;
    if (!activeId) {
      setReport(null);
      return undefined;
    }

    (async () => {
      const [localSessions, localAttempts, goals, rewards] = await Promise.all([
        getSessions(activeId),
        getAttempts(activeId),
        getGoals(activeId),
        getRewards(activeId),
      ]);

      let remoteSessions = [];
      let remoteAttempts = [];
      try {
        const remote = await fetchReports(activeId);
        remoteSessions = remote?.data?.sessions || [];
        remoteAttempts = remote?.data?.attempts || [];
      } catch {
        // Offline-first fallback: use phone records when unreachable.
      }

      const sessions = mergeByKey(localSessions, remoteSessions, (s) => s.clientId);
      const attempts = mergeByKey(
        localAttempts,
        remoteAttempts,
        (a) => `${a.sessionClientId}::${a.promptId}::${a.at}`,
      );

      if (active) {
        setReport(
          buildWeeklyReport({
            child,
            sessions,
            attempts,
            goals: goals || [],
            rewards,
            periodDays: PERIOD_DAYS[period] || 7,
          }),
        );
      }
    })();

    return () => { active = false; };
  }, [activeId, child, period]);

  const shareReport = async () => {
    if (!report) return;
    let message = formatWeeklyReportText(report, language);
    if (activeId) {
      try {
        const res = await fetchReportSummary(activeId, {
          period,
          lang: language,
          tzOffsetMinutes: -new Date().getTimezoneOffset(),
        });
        if (res?.data?.formattedText) {
          message = res.data.formattedText;
        }
      } catch {
        // Keep offline formatted summary
      }
    }
    if (canPresent()) Share.share({ message }).catch(() => {});
  };

  const handleExportPdf = async () => {
    if (!activeId || exporting) return;
    setExporting(true);
    setExportStatus(null);
    let savedPath = null;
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

      const dir = fs?.dirs?.CacheDir || fs?.dirs?.DocumentDir;
      if (!dir) {
        throw new Error('Storage directory unavailable');
      }
      const safeSlug = String(child?.name || 'child')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'child';
      savedPath = `${dir}/progress-report-${safeSlug}-${period}.pdf`;

      await fs.writeFile(savedPath, res.data);
      if (!canPresent()) return;
      setExportStatus({ ok: true, text: t.pdfSuccess(kb) });
    } catch {
      setExportStatus({ ok: false, text: t.pdfOffline });
      setExporting(false);
      return;
    }

    try {
      await open.file(savedPath, { mime: 'application/pdf' });
    } catch {
      if (canPresent()) await open.chooser(savedPath, { mime: 'application/pdf', title: t.exportPdf }).catch(() => {});
    } finally {
      setExporting(false);
    }
  };

  const rtl = language === 'ur';

  return <SafeAreaView style={styles.screen}>
    <ScreenHeader title={t.title} onBack={onBack} language={language} />
    <ScrollView contentContainerStyle={styles.content}>
      {!activeId || !report ? (
        <View style={styles.card}><Text style={[textStyle('body', language), styles.muted]}>{t.noChild}</Text></View>
      ) : (
        <>
          <OptionPicker
            label={t.periodLabel}
            options={[
              { label: t.periods['7d'], value: '7d' },
              { label: t.periods['14d'], value: '14d' },
              { label: t.periods['30d'], value: '30d' },
            ]}
            value={period}
            onChange={(next) => { setPeriod(next); setExportStatus(null); }}
            language={language}
          />

          <View style={styles.card}>
            <Text style={[textStyle('headlineSm', language), styles.heading]}>
              {t.summaryTitle(PERIOD_DAYS[period] || 7)}
            </Text>
            <View style={[styles.row, rtl && styles.flip]}>
              <Text style={[textStyle('body', language), styles.muted]}>{t.sessions}</Text>
              <Text style={[textStyle('labelLg', language), styles.text]}>{report.sessionsCount}</Text>
            </View>
            <View style={[styles.row, rtl && styles.flip]}>
              <Text style={[textStyle('body', language), styles.muted]}>{t.minutes}</Text>
              <Text style={[textStyle('labelLg', language), styles.text]}>{report.minutes}</Text>
            </View>
            <View style={[styles.row, rtl && styles.flip]}>
              <Text style={[textStyle('body', language), styles.muted]}>{t.accuracy}</Text>
              <Text style={[textStyle('labelLg', language), styles.text]}>
                {report.correct}/{report.practiced} ({report.accuracyPercent}%)
              </Text>
            </View>
            <View style={[styles.row, rtl && styles.flip]}>
              <Text style={[textStyle('body', language), styles.muted]}>{t.stars}</Text>
              <Text style={[textStyle('labelLg', language), styles.text]}>{report.starsEarned} ★</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={[textStyle('headlineSm', language), styles.heading]}>{t.goalsTitle}</Text>
            {report.goalProgress.length === 0 ? (
              <Text style={[textStyle('body', language), styles.muted]}>{t.noGoals}</Text>
            ) : (
              report.goalProgress.map(({ goal, percent }) => (
                <View key={goal.id} style={[styles.row, rtl && styles.flip]}>
                  <Text style={[textStyle('body', language), styles.text]}>{goal.skill || goal.type}</Text>
                  <Text style={[textStyle('label', language), styles.accent]}>{percent}%</Text>
                </View>
              ))
            )}
          </View>

          <ActionButton
            testID="export-pdf"
            title={exporting ? t.exporting : t.exportPdf}
            disabled={exporting}
            language={language}
            onPress={handleExportPdf}
          />
          {exportStatus && (
            <View testID="pdf-export-status" style={styles.noteCard}>
              <Text style={[textStyle('label', language), exportStatus.ok ? styles.success : styles.error]}>
                {exportStatus.text}
              </Text>
            </View>
          )}
          <ActionButton
            testID="share-report"
            title={t.share}
            variant="secondary"
            language={language}
            onPress={shareReport}
          />
          <View style={styles.noteCard}>
            <Text style={[textStyle('labelSm', language), styles.muted]}>{t.disclaimer}</Text>
          </View>
        </>
      )}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.md },
  flip: { flexDirection: 'row-reverse' },
  card: {
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    gap: spacing.sm,
    ...shadows.card,
  },
  noteCard: { padding: spacing.md, borderRadius: radius.input, backgroundColor: colors.surface },
  heading: { color: colors.text },
  text: { color: colors.text },
  muted: { color: colors.textMuted },
  accent: { color: colors.primary },
  success: { color: colors.success },
  error: { color: colors.error },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
