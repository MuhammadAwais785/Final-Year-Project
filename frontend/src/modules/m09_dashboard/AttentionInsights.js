import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ParentCard } from '../../components/ParentPage';
import ActionButton from '../../components/ActionButton';
import { colors, radius, spacing, textStyle, touch } from '../../theme';
import { attentionPeriod } from './attentionStats';
import { PRACTICE_TEXT, shortDate } from './practiceText';
import { Detail } from './ProgressSections';

const COPY = {
  en: {
    title: 'Attention insights', off: 'Camera off', blocked: 'Camera access blocked in phone settings',
    allowed: 'Camera allowed for games', local: 'On this phone', sync: 'Sync enabled',
    enable: 'To see patterns, turn on Save attention insights in Consent & permissions.',
    failed: 'Could not read attention history.', retry: 'Try again',
    days: '7 days', weeks: '4 weeks', empty: 'No camera time recorded in this period.',
    camera: 'Camera time', clear: 'Clear view', turns: 'Head turns', waves: 'Doctor waves', pauses: 'Attention pauses',
    note: 'Clear view means one face was visible. A head turn can happen for many reasons. These counts do not measure mood or focus.',
    explore: 'Tap a bar for details.', total: 'All dates',
    unclear: 'There was no clear view long enough to count turns.',
  },
  ur: {
    title: 'توجہ کا خلاصہ', off: 'کیمرہ بند ہے', blocked: 'فون کی سیٹنگز میں کیمرے کی اجازت بند ہے',
    allowed: 'کھیل میں کیمرے کی اجازت ہے', local: 'اسی فون پر', sync: 'اکاؤنٹ سے ہم آہنگی فعال ہے',
    enable: 'تفصیل کے لیے اجازت نامہ اور پرائیویسی میں توجہ کا خلاصہ محفوظ کرنے کا اختیار آن کریں۔',
    failed: 'توجہ کا ریکارڈ نہیں مل سکا۔', retry: 'دوبارہ کوشش کریں',
    days: '۷ دن', weeks: '۴ ہفتے', empty: 'اس مدت میں کیمرے کا وقت ریکارڈ نہیں ہوا۔',
    camera: 'کیمرے کا وقت', clear: 'واضح منظر', turns: 'سر موڑنے کی تعداد', waves: 'ڈاکٹر کے اشارے', pauses: 'توجہ کے وقفے',
    note: 'واضح منظر میں ایک چہرہ دکھائی دیا۔ سر موڑنے کی کئی وجوہات ہو سکتی ہیں۔ یہ اعداد بچے کا موڈ یا توجہ کا درجہ نہیں بتاتے۔',
    explore: 'تفصیل کے لیے کسی کالم پر ٹیپ کریں۔', total: 'تمام تاریخیں',
    unclear: 'سر کا رخ گننے کے لیے واضح منظر کافی دیر تک نہیں ملا۔',
  },
};

function chartRange(point, language) {
  const day = (at) => shortDate(at, language);
  return point.start === point.end ? day(point.end) : day(point.start) + ' – ' + day(point.end);
}

function Timeline({ rows, language }) {
  const t = COPY[language];
  const [weekly, choose] = useState(false);
  const [selected, select] = useState(null);
  const { totals, points } = useMemo(() => attentionPeriod(rows, weekly), [rows, weekly]);
  const current = points[selected] || totals;
  const peak = Math.max(1, ...points.map((point) => point.monitoredMs));
  const reverse = language === 'ur' && styles.reverse;
  const label = textStyle('label', language);
  const small = textStyle('labelSm', language);
  function time(ms) {
    const seconds = Math.round(ms / 1000);
    if (ms > 0 && !seconds) return language === 'ur' ? 'ایک سیکنڈ سے کم' : '<1 sec';
    return PRACTICE_TEXT[language].duration(Math.floor(seconds / 60), seconds % 60);
  }

  return <>
    <View style={[styles.tabs, reverse]}>
      {[false, true].map((period) => <Pressable key={String(period)} accessibilityRole="tab"
        accessibilityState={{ selected: period === weekly }} style={[styles.tab, period === weekly && styles.active]}
        onPress={() => { choose(period); select(null); }}>
        <Text style={[label, { color: period === weekly ? colors.card : colors.brandInk }]}>{period ? t.weeks : t.days}</Text>
      </Pressable>)}
    </View>
    {!totals.monitoredMs ? <Text style={[label, styles.body]}>{t.empty}</Text> : <>
      <View style={styles.panel}>
        <Text style={[small, styles.muted]}>{points[selected] ? chartRange(current, language)
          : chartRange({ start: points[0].start, end: points[points.length - 1].end }, language)}</Text>
        <Text accessibilityLiveRegion="polite" style={[textStyle('headlineSm', language), styles.light]}>
          {time(current.monitoredMs)}
        </Text>
        <View style={[styles.legend, reverse]}>
          <Text style={[small, styles.muted]}>● {t.camera}</Text>
          <Text style={[small, styles.mint]}>● {t.clear}</Text>
        </View>
        <View style={[styles.bars, reverse]}>
          {points.map((point, index) => {
            const picked = selected === index;
            const range = chartRange(point, language);
            return <Pressable key={point.start} accessibilityRole="button" accessibilityState={{ selected: picked }}
              accessibilityLabel={[range, t.camera, time(point.monitoredMs), t.clear, time(point.reliableMs)].join(', ')}
              onPress={() => select(picked ? null : index)} style={[styles.slot, picked && styles.picked]}>
              <View style={styles.plot}>
                {!!point.monitoredMs && <View style={[styles.bar, { height: Math.max(2, 84 * point.monitoredMs / peak) }]}>
                  <View style={[styles.fill, { height: (100 * point.reliableMs / point.monitoredMs) + '%' }]} />
                </View>}
              </View>
              <Text style={[small, styles.light]}>{weekly ? shortDate(point.start, language) :
                new Date(point.start).getDate()}</Text>
            </Pressable>;
          })}
        </View>
        {selected === null ? <Text style={[small, styles.muted]}>{t.explore}</Text>
          : <Pressable accessibilityRole="button" onPress={() => select(null)} style={styles.all}>
            <Text style={[label, styles.mint]}>{t.total}</Text>
          </Pressable>}
      </View>
      <Detail language={language} label={t.clear} value={time(current.reliableMs)} />
      {!current.monitoredMs ? <Text style={[small, styles.body]}>{t.empty}</Text>
        : !current.reliableMs ? <Text style={[small, styles.body]}>{t.unclear}</Text>
        : ['turns', 'waves', 'pauses'].map((key) =>
        <Detail key={key} language={language} label={t[key]} value={String(current[key])} />)}
      <Text style={[small, styles.body]}>{t.note}</Text>
    </>}
  </>;
}

export default function AttentionInsights({ data, language, retry }) {
  const t = COPY[language];
  if (!data) return null;
  return <ParentCard icon="camera" testID="attention-insights" title={t.title} language={language}>
    {data.failed ? <>
      <Text accessibilityRole="alert" style={[textStyle('body', language), styles.body]}>{t.failed}</Text>
      <ActionButton variant="soft" title={t.retry} onPress={retry} language={language} />
    </> : <>
      <Text style={[textStyle('label', language), styles.body]}>
        {[t[data.camera], data.mode === 'off' ? null : t[data.mode]].filter(Boolean).join(' · ')}
      </Text>
      {data.mode === 'off' ? <Text style={[textStyle('body', language), styles.body]}>{t.enable}</Text>
        : <Timeline rows={data.rows} language={language} />}
    </>}
  </ParentCard>;
}

const styles = StyleSheet.create({
  reverse: { flexDirection: 'row-reverse' },
  body: { color: colors.welcomeBody },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: radius.input, backgroundColor: colors.chartTrack },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: touch.parent, borderRadius: 13 },
  active: { backgroundColor: colors.brand },
  panel: { borderRadius: radius.bubble, backgroundColor: colors.chartNight, padding: spacing.md, gap: spacing.xs },
  muted: { color: colors.chartTick },
  mint: { color: colors.chartMint },
  light: { color: colors.card, textAlign: 'center' },
  legend: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  bars: { flexDirection: 'row', paddingTop: spacing.sm },
  slot: { alignItems: 'center', flex: 1, paddingVertical: spacing.xs, gap: spacing.xs, borderRadius: 10 },
  picked: { backgroundColor: colors.chartGrid },
  plot: { height: 86, width: '100%', alignItems: 'center', justifyContent: 'flex-end',
    borderBottomWidth: 1, borderBottomColor: colors.chartGrid },
  bar: { width: '55%', maxWidth: 34, backgroundColor: colors.chartTick, justifyContent: 'flex-end', borderTopLeftRadius: 6,
    borderTopRightRadius: 6, overflow: 'hidden' },
  fill: { backgroundColor: colors.chartMint },
  all: { minHeight: touch.parent, alignItems: 'center', justifyContent: 'center' },
});
