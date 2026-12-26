import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getSyncStatus } from '../../api/sync';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import { getPendingCount } from './pendingSync';
import { syncPhase } from './syncResult';
import { syncWithRetry } from './syncService';

const TEXT = {
  en: {
    title: 'Cloud sync',
    checking: 'Checking sync status…',
    offline: 'Offline. Saved on this device. Sync will resume when you reconnect.',
    syncing: 'Syncing your data…',
    failed: 'Sync failed. Try again.',
    unavailable: 'Could not check sync status. Try again.',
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
      let pending;
      try {
        pending = await getPendingCount(childId);
      } catch {
        if (current) setSnapshot({ status, problem: 'unavailable' });
        return;
      }
      if (!current) return;
      setSnapshot({ status, pending });
      if (['syncing', 'offline', 'failed'].includes(status?.phase)) return;
      try {
        const { data } = await getSyncStatus(childId);
        if ((data?.childId !== undefined && data.childId !== childId) ||
          !Number.isInteger(data?.counts?.sessions) || data.counts.sessions < 0) {
          throw new Error('Invalid sync status');
        }
        if (current) setSnapshot({ status, pending, cloud: data });
      } catch {
        if (current) setSnapshot({ status, pending, problem: 'unavailable' });
      }
    }
    refresh();
    return () => { current = false; };
  }, [childId, status]);
  return snapshot.status === status ? snapshot : {};
}

function displayPhase(phase, { problem, pending, cloud }) {
  if (phase === 'syncing') return phase;
  if (problem) return problem;
  if (phase === 'failed' || phase === 'offline') return phase;
  if (pending > 0) return 'pending';
  if (!cloud || pending !== 0) return 'checking';
  return phase === 'done' || cloud.lastSyncedAt ? 'done' : 'never';
}

export default function ChildSyncCard({ childId, language, syncStatus, onSyncNow }) {
  const t = TEXT[language];
  const busy = useRef(false);
  const [manual, setManual] = useState(null);
  // The scheduler can supersede a manual result, e.g. on reconnect.
  const status = manual && manual.previous === syncStatus ? manual : syncStatus;
  const snapshot = useSyncSnapshot(childId, status);
  const phase = displayPhase(status?.phase, snapshot);
  const retry = phase === 'failed' || phase === 'unavailable';
  const syncing = phase === 'syncing';

  const handleSyncNow = async () => {
    if (busy.current || syncing) return;
    busy.current = true;
    setManual({ previous: syncStatus, phase: 'syncing' });
    try {
      const result = await (onSyncNow ? onSyncNow(childId) : syncWithRetry([childId]));
      setManual({ previous: syncStatus, phase: syncPhase(result) });
    } catch {
      setManual({ previous: syncStatus, phase: 'failed' });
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
      <ActionButton
        testID="portal-sync-now"
        title={syncing ? t.syncing : retry ? t.retry : t.sync}
        variant="brand"
        disabled={syncing || syncStatus?.phase === 'offline'}
        language={language}
        onPress={handleSyncNow}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radius.bubble, backgroundColor: colors.card, gap: spacing.sm, ...shadows.card },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reverse: { flexDirection: 'row-reverse' },
  title: { flex: 1, color: colors.brandInk },
  body: { color: colors.welcomeBody },
  error: { color: colors.error },
  success: { color: colors.success },
});
