import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getSyncStatus } from '../../api/sync';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import { getPendingCount } from './pendingSync';
import { syncPhase } from './syncResult';
import { createAccountSync } from './syncRunner';
import { readSyncHistory } from './syncHistory';

const TEXT = {
  en: {
    title: 'Cloud sync',
    checking: 'Checking sync status…',
    offline: 'Offline. Saved on this device. Sync will resume when you reconnect.',
    syncing: 'Syncing your data…',
    failed: 'Sync failed. Try again.',
    unavailable: 'Could not check sync status. Try again.',
    battery: 'Sync paused at low battery. Plug in your phone to resume.',
    partial: 'Some records synced. The rest are saved here. Try again.',
    last: 'Last successful sync',
    recent: 'Recent activity',
    confirmed: (n) => `${n} confirmed`,
    labels: { done: 'Synced', partial: 'Partly synced', failed: 'Failed' },
    reasons: { battery: 'Plug in to resume.', local: 'Keep your app data and try again.', connection: 'Check your connection.', conflict: 'Another device made a change. Retry sync.',
      permission: 'Review sharing permissions.', rejected: 'A record needs review.' },
    conflicts: { goals: 'Kept the updated cloud goals.', avatar: 'Kept the updated Doctor settings.',
      consent: 'Kept the more restrictive permissions.', baseline: 'Kept the latest screening from the cloud.' },
    never: 'Not synced yet.',
    done: 'All up to date',
    pending: (n) => n === 1 ? '1 record waiting to sync' : `${n} records waiting to sync`,
    backedUp: (n) => n === 1 ? '1 session backed up' : `${n} sessions backed up`,
    sync: 'Sync Now',
    retry: 'Try Again',
  },
  ur: {
    title: 'کلاؤڈ سنک کی صورتحال',
    checking: 'سنک کی صورتحال معلوم کی جا رہی ہے…',
    offline: 'انٹرنیٹ دستیاب نہیں۔ ڈیٹا اس فون پر محفوظ ہے۔ انٹرنیٹ آتے ہی سنک دوبارہ شروع ہو گا۔',
    syncing: 'آپ کا ڈیٹا سنک ہو رہا ہے…',
    failed: 'سنک نہیں ہو سکا۔ دوبارہ کوشش کریں۔',
    unavailable: 'سنک کی صورتحال معلوم نہیں ہو سکی۔ دوبارہ کوشش کریں۔',
    battery: 'بیٹری کم ہونے کی وجہ سے سنک رک گیا ہے۔ فون چارج پر لگائیں۔',
    partial: 'کچھ ریکارڈ سنک ہوئے۔ باقی اس فون پر محفوظ ہیں۔ دوبارہ کوشش کریں۔',
    last: 'آخری کامیاب سنک',
    recent: 'حالیہ سرگرمی',
    confirmed: (n) => `${n} ریکارڈ کی تصدیق ہوئی`,
    labels: { done: 'سنک مکمل', partial: 'جزوی سنک', failed: 'ناکام' },
    reasons: { battery: 'فون چارج پر لگائیں۔', local: 'ایپ کا ڈیٹا محفوظ رکھیں اور دوبارہ کوشش کریں۔', connection: 'انٹرنیٹ چیک کریں۔', conflict: 'دوسرے فون سے تبدیلی ہوئی۔ دوبارہ سنک کریں۔',
      permission: 'ڈیٹا شیئر کرنے کی اجازت دیکھیں۔', rejected: 'ایک ریکارڈ کا جائزہ لیں۔' },
    conflicts: { goals: 'کلاؤڈ کے تازہ اہداف رکھے گئے۔', avatar: 'ڈاکٹر کی تازہ ترتیبات رکھی گئیں۔',
      consent: 'زیادہ محدود اجازتیں رکھی گئیں۔', baseline: 'کلاؤڈ سے تازہ اسکریننگ رکھی گئی۔' },
    never: 'ابھی سنک نہیں ہوا۔',
    done: 'تمام ڈیٹا سنک ہو گیا ہے۔',
    pending: (n) => n === 1 ? '۱ ریکارڈ سنک ہونا باقی ہے۔' : `${n} ریکارڈ سنک ہونا باقی ہیں۔`,
    backedUp: (n) => n === 1 ? '1 سیشن کلاؤڈ پر محفوظ ہے' : `${n} سیشن کلاؤڈ پر محفوظ ہیں`,
    sync: 'ابھی سنک کریں',
    retry: 'دوبارہ کوشش کریں',
  },
};

// Read local work independently of the network. An old cloud total cannot confirm a new upload.
function useSyncSnapshot(childId, status) {
  const [snapshot, setSnapshot] = useState({});
  useEffect(() => {
    let current = true;
    async function refresh() {
      let local;
      try {
        const [pending, history] = await Promise.all([getPendingCount(childId), readSyncHistory(childId)]);
        local = { status, childId, pending, history };
      } catch {
        if (current) setSnapshot({ status, childId, problem: 'unavailable' });
        return;
      }
      if (!current) return;
      setSnapshot(local);
      if (['syncing', 'offline', 'battery', 'failed', 'partial'].includes(status?.phase)) return;
      try {
        const { data } = await getSyncStatus(childId);
        if ((data?.childId !== undefined && data.childId !== childId) ||
          !Number.isInteger(data?.counts?.sessions) || data.counts.sessions < 0) {
          throw new Error('Invalid sync status');
        }
        if (current) setSnapshot({ ...local, cloud: data });
      } catch {
        if (current) setSnapshot({ ...local, problem: 'unavailable' });
      }
    }
    refresh();
    return () => { current = false; };
  }, [childId, status]);
  return snapshot.childId === childId && snapshot.status === status ? snapshot : {};
}

function displayPhase(phase, { problem, pending, cloud }) {
  if (phase === 'syncing') return phase;
  if (problem) return problem;
  if (['failed', 'offline', 'battery', 'partial'].includes(phase)) return phase;
  if (pending > 0) return 'pending';
  if (!cloud || pending !== 0) return 'checking';
  return phase === 'done' || cloud.lastSyncedAt ? 'done' : 'never';
}

function SyncHistory({ history, language, t }) {
  if (!history?.entries?.length) return null;
  const date = (at) => new Date(at).toLocaleString(language === 'ur' ? 'ur-PK' : 'en-GB', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const style = [textStyle('body', language), styles.body];
  return (
    <View style={styles.history}>
      {!!history.lastSuccess && <Text style={style}>{t.last} · {date(history.lastSuccess)}</Text>}
      <Text style={[textStyle('labelLg', language), styles.heading]}>{t.recent}</Text>
      {history.entries.slice(0, 3).map((entry, index) => (
        <View key={entry.at + '-' + index}>
          <Text style={style}>
            {date(entry.at)} · {t.labels[entry.phase]}{entry.confirmed ? ' · ' + t.confirmed(entry.confirmed) : ''}
          </Text>
          {!!t.reasons[entry.reason] && <Text style={style}>{t.reasons[entry.reason]}</Text>}
          {entry.conflicts?.map((key) => <Text key={key} style={style}>{t.conflicts[key]}</Text>)}
        </View>
      ))}
    </View>
  );
}

export default function ChildSyncCard({ childId, language, syncStatus, onSyncNow }) {
  const t = TEXT[language];
  const busy = useRef(false);
  const [manual, setManual] = useState(null);
  // The scheduler can supersede a manual result, e.g. on reconnect.
  const status = manual && manual.previous === syncStatus ? manual : syncStatus;
  const snapshot = useSyncSnapshot(childId, status);
  const phase = displayPhase(status?.phase, snapshot);
  const retry = ['failed', 'partial', 'unavailable'].includes(phase);
  const owner = useRef(childId);
  useEffect(() => {
    owner.current = childId;
    return () => { owner.current = null; };
  }, [childId]);
  const syncing = phase === 'syncing';

  const handleSyncNow = async () => {
    if (busy.current || syncing) return;
    busy.current = true;
    setManual({ previous: syncStatus, phase: 'syncing' });
    try {
      const result = await (onSyncNow ? onSyncNow(childId) :
        createAccountSync()([childId], { isActive: () => owner.current === childId }));
      if (owner.current === childId) setManual({ previous: syncStatus, phase: syncPhase(result) });
    } catch {
      if (owner.current === childId) setManual({ previous: syncStatus, phase: 'failed' });
    } finally {
      busy.current = false;
    }
  };

  return (
    <View testID="sync-status-card" style={styles.card}>
      <View style={[styles.header, language === 'ur' && styles.reverse]}>
        <ParentIcon name="cloud" background={colors.welcomeSky} />
        <Text style={[textStyle('labelLg', language), styles.title]}>{t.title}</Text>
      </View>
      {phase !== 'pending' && (
        <Text testID="sync-message" accessibilityLiveRegion="polite"
          style={[textStyle('body', language), styles.body, retry && styles.error, phase === 'done' && styles.success]}>
          {t[phase]}
        </Text>
      )}
      {snapshot.pending > 0 && (
        <Text testID="sync-pending" accessibilityLiveRegion="polite" style={[textStyle('body', language), styles.body]}>
          {t.pending(snapshot.pending)}
        </Text>
      )}
      {snapshot.cloud?.lastSyncedAt && (
        <Text style={[textStyle('body', language), styles.body]}>{t.backedUp(snapshot.cloud.counts.sessions)}</Text>
      )}
      <SyncHistory history={snapshot.history} language={language} t={t} />
      <ActionButton
        testID="portal-sync-now"
        title={syncing ? t.syncing : retry ? t.retry : t.sync}
        variant="brand"
        disabled={syncing || phase === 'offline' || phase === 'battery'}
        language={language}
        onPress={handleSyncNow}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radius.bubble, backgroundColor: colors.card, gap: spacing.sm, ...shadows.card },
  history: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  heading: { color: colors.brandInk },
  title: { flex: 1, color: colors.brandInk },
  body: { color: colors.welcomeBody },
  error: { color: colors.error },
  success: { color: colors.success },
});
