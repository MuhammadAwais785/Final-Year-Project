import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dismissIntervention, listInterventions } from '../../api/interventions';
import { getSyncStatus } from '../../api/sync';
import ActionButton from '../../components/ActionButton';
import LanguageToggle from '../../components/LanguageToggle';
import OptionPicker from '../../components/OptionPicker';
import ScreenHeader from '../../components/ScreenHeader';
import { useAuth } from '../../context/AuthContext';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useLanguage, useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import ToggleSwitch from '../../components/ToggleSwitch';
import { syncAllChildren } from '../m08_sync/syncService';
import * as defaultHelper from '../m03_games/helperStore';

const PORTAL_TEXT = {
  en: {
    title: 'Parent Portal',
    permissionsSaved: 'Permissions saved on this phone. Games are available for this child.',
    permissionsOff: 'Permissions saved on this phone. Games are off for this child.',
    greeting: (name) => (name ? `Welcome, ${name}` : 'Welcome'),
    pinNotices: {
      created: 'Parent PIN saved. You can now use it offline on this phone.',
      reset: 'Parent PIN updated. Use your new PIN next time.',
    },
    activeChild: 'Active Child Profile',
    noChild: 'No child profile yet. Add one to begin.',
    alertHeading: 'Gentle Update',
    viewDashboard: 'View Progress',
    dismissAlert: 'Dismiss',
    syncHeading: 'Cloud Sync Status',
    syncNever: 'Not synced yet — offline data stays safe on phone.',
    syncReady: (count) => `${count} session(s) backed up to cloud`,
    syncNow: 'Sync Now',
    syncing: 'Syncing…',
    syncDone: 'All up to date',
    dashboard: 'Progress Dashboard',
    reports: 'Weekly Reports',
    addChild: 'Add a Child',
    consent: 'Consent & Permissions',
    baseline: 'Baseline Screening',
    goals: 'Learning Goals',
    avatar: 'Doctor Customisation',
    account: 'Account Settings',
    logout: 'Log Out',
    helperTitle: 'Helper mode',
    helperBody: 'When the app is not sure, a grown-up beside the child can hold a button to count the answer as right.',
  },
  ur: {
    title: 'والدین پورٹل',
    permissionsSaved: 'اجازتیں اس فون پر محفوظ ہو گئیں۔ اس بچے کے لیے کھیل دستیاب ہیں۔',
    permissionsOff: 'اجازتیں اس فون پر محفوظ ہو گئیں۔ اس بچے کے لیے کھیل بند ہیں۔',
    greeting: (name) => (name ? `خوش آمدید، ${name}` : 'خوش آمدید'),
    pinNotices: {
      created: 'پن محفوظ ہو گیا ہے۔ اب آپ اس فون پر انٹرنیٹ کے بغیر بھی یہ پن استعمال کر سکتے ہیں۔',
      reset: 'پن تبدیل ہو گیا ہے۔ اگلی بار اپنا نیا پن درج کریں۔',
    },
    activeChild: 'منتخب بچے کا پروفائل',
    noChild: 'ابھی کوئی بچے کا پروفائل نہیں ہے۔ شروع کرنے کے لیے شامل کریں۔',
    alertHeading: 'نرم اطلاع',
    viewDashboard: 'پیش رفت دیکھیں',
    dismissAlert: 'بند کریں',
    syncHeading: 'کلاؤڈ سنک کی صورتحال',
    syncNever: 'ابھی سنک نہیں ہوا — آف لائن ڈیٹا فون میں محفوظ ہے۔',
    syncReady: (count) => `${count} سیشن کلاؤڈ پر محفوظ ہیں`,
    syncNow: 'ابھی سنک کریں',
    syncing: 'سنک ہو رہا ہے…',
    syncDone: 'ڈیٹا اپڈیٹ ہے',
    dashboard: 'پیش رفت ڈیش بورڈ',
    reports: 'ہفتہ وار رپورٹس',
    addChild: 'بچہ شامل کریں',
    consent: 'اجازت نامہ اور پرائیویسی',
    baseline: 'ابتدائی اسکریننگ',
    goals: 'سیکھنے کے اہداف',
    avatar: 'ڈاکٹر کی ترتیبات',
    account: 'اکاؤنٹ کی ترتیبات',
    logout: 'لاگ آؤٹ',
    helperTitle: 'مددگار موڈ',
    helperBody: 'جب ایپ کو یقین نہ ہو تو بچے کے پاس بیٹھے والدین بٹن دبا کر جواب کو درست مان سکتے ہیں۔',
  },
};

/**
 * Parent Portal hub (UI-8, BR-19). Reached after Parent PIN verification.
 */
export default function ParentPortalScreen({ onBack, onNavigate, onSyncNow, pinNotice, consentNotice, language: languageProp, helper = defaultHelper }) {
  const language = useScreenLanguage(languageProp);
  const { setLanguage } = useLanguage();
  const t = PORTAL_TEXT[language];
  const { guardian, profiles, logout } = useAuth();
  const [helperOn, setHelperOn] = useState(false);
  const { child, setChild, clearChildren } = useChildProfile();

  const [alerts, setAlerts] = useState([]);
  const [showNotice, setShowNotice] = useState(Boolean(pinNotice || consentNotice));
  useEffect(() => {
    if (!pinNotice && !consentNotice) return undefined;
    setShowNotice(true);
    const timer = setTimeout(() => setShowNotice(false), 6000);
    return () => clearTimeout(timer);
  }, [pinNotice, consentNotice]);
  const notice = consentNotice
    ? consentNotice.childId === child?._id && (consentNotice.enabled ? t.permissionsSaved : t.permissionsOff)
    : t.pinNotices[pinNotice];
  const [syncInfo, setSyncInfo] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const loadPortalExtras = useCallback(async (childId) => {
    if (!childId) {
      setAlerts([]);
      setSyncInfo(null);
      return;
    }

    const [alertsRes, syncRes] = await Promise.all([
      listInterventions({ childId, unacknowledgedOnly: true }).catch(() => null),
      getSyncStatus(childId).catch(() => null),
    ]);

    if (alertsRes?.data?.activeAlerts) {
      setAlerts(alertsRes.data.activeAlerts);
    }
    if (syncRes?.data) {
      setSyncInfo(syncRes.data);
    }
  }, []);

  useEffect(() => {
    loadPortalExtras(child?._id);
  }, [child?._id, loadPortalExtras]);

  const childId = child?._id;
  useEffect(() => {
    let active = true;
    setHelperOn(false);
    Promise.resolve(helper.getHelperMode(childId)).then((on) => { if (active) setHelperOn(on === true); }).catch(() => {});
    return () => { active = false; };
  }, [childId, helper]);
  const toggleHelper = (on) => {
    setHelperOn(on);
    Promise.resolve(helper.setHelperMode(childId, on)).catch(() => setHelperOn(!on)); // a failed save shows the old value again
  };

  const handleDismissAlert = async (breakEventId) => {
    setAlerts((prev) => prev.filter((a) => a.id !== breakEventId && a.breakEventId !== breakEventId));
    await dismissIntervention(breakEventId).catch(() => {});
  };

  const handleSyncNow = async () => {
    if (!child?._id || syncing) return;
    setSyncing(true);
    try {
      if (onSyncNow) {
        await Promise.resolve(onSyncNow());
      } else {
        await syncAllChildren([child._id]);
      }
      await loadPortalExtras(child._id);
    } catch {
      // Offline mode keeps local queue intact
    } finally {
      setSyncing(false);
    }
  };

  const childOptions = (profiles || []).map((p) => ({
    label: `${p.name} (${p.age})`,
    value: p._id,
    language: p.language,
  }));

  const handleLogout = () => {
    clearChildren();
    logout();
  };

  const rtl = language === 'ur';

  return <SafeAreaView style={styles.screen}>
    <ScreenHeader
      title={t.title}
      onBack={onBack}
      language={language}
      right={<LanguageToggle language={language} onChange={setLanguage} />}
    />
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[textStyle('headlineMd', language), styles.greeting]}>{t.greeting(guardian?.name)}</Text>

      {showNotice && notice && (
        <View testID={consentNotice ? 'consent-success' : 'parent-pin-success'} style={styles.pinSuccess}>
          <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.pinSuccessText]}>
            {notice}
          </Text>
        </View>
      )}

      {alerts.map((alert) => (
        <View key={alert.id} testID={`gentle-alert-${alert.id}`} style={styles.alertCard}>
          <Text style={[textStyle('label', language), styles.alertHeading]}>{t.alertHeading}</Text>
          <Text style={[textStyle('body', language), styles.alertBody]}>
            {alert.message?.[language] || alert.message?.en}
          </Text>
          <View style={[styles.alertActions, rtl && styles.flip]}>
            <ActionButton
              testID={`view-alert-${alert.id}`}
              title={t.viewDashboard}
              variant="secondary"
              language={language}
              onPress={() => onNavigate('Dashboard')}
            />
            <ActionButton
              testID={`dismiss-alert-${alert.id}`}
              title={t.dismissAlert}
              variant="tertiary"
              language={language}
              onPress={() => handleDismissAlert(alert.breakEventId || alert.id)}
            />
          </View>
        </View>
      ))}

      <View style={styles.card}>
        {childOptions.length > 0 ? (
          <OptionPicker
            label={t.activeChild}
            options={childOptions}
            value={child?._id}
            onChange={(id) => {
              const picked = profiles.find((p) => p._id === id);
              if (picked) setChild(picked);
            }}
            language={language}
            wrap
          />
        ) : (
          <Text style={[textStyle('body', language), styles.muted]}>{t.noChild}</Text>
        )}
      </View>

      {child && (
        <View testID="helper-card" style={styles.card}>
          <View style={[styles.helperRow, language === 'ur' && styles.helperRowRtl]}>
            <Text style={[textStyle('labelLg', language), styles.helperTitle]}>{t.helperTitle}</Text>
            <ToggleSwitch testID="helper-switch" label={t.helperTitle} value={helperOn} onValueChange={toggleHelper} />
          </View>
          <Text style={[textStyle('body', language), styles.muted]}>{t.helperBody}</Text>
        </View>
      )}

      {child && (
        <View testID="sync-status-card" style={styles.card}>
          <View style={[styles.syncRow, rtl && styles.flip]}>
            <View style={styles.syncInfo}>
              <Text style={[textStyle('headlineSm', language), styles.syncTitle]}>{t.syncHeading}</Text>
              <Text style={[textStyle('body', language), styles.muted]}>
                {syncInfo?.lastSyncedAt
                  ? t.syncReady(syncInfo.counts?.sessions || 0)
                  : t.syncNever}
              </Text>
            </View>
            {syncInfo?.lastSyncedAt && (
              <View style={styles.syncPill}>
                <Text style={[textStyle('labelSm', language), styles.syncPillText]}>{t.syncDone}</Text>
              </View>
            )}
          </View>
          <ActionButton
            testID="portal-sync-now"
            title={syncing ? t.syncing : t.syncNow}
            variant="secondary"
            disabled={syncing}
            language={language}
            onPress={handleSyncNow}
          />
        </View>
      )}

      <View style={styles.actions}>
        <ActionButton testID="nav-dashboard" title={t.dashboard} language={language} disabled={!child} onPress={() => onNavigate('Dashboard')} />
        <ActionButton testID="nav-reports" title={t.reports} variant="secondary" language={language} disabled={!child} onPress={() => onNavigate('Reports')} />
        <ActionButton testID="nav-add-child" title={t.addChild} variant="secondary" language={language} onPress={() => onNavigate('ChildProfile')} />
        <ActionButton testID="nav-consent" title={t.consent} variant="secondary" language={language} disabled={!child} onPress={() => onNavigate('Consent')} />
        <ActionButton testID="nav-baseline" title={t.baseline} variant="secondary" language={language} disabled={!child} onPress={() => onNavigate('Baseline')} />
        <ActionButton testID="nav-goals" title={t.goals} variant="secondary" language={language} disabled={!child} onPress={() => onNavigate('Goals')} />
        <ActionButton testID="nav-avatar" title={t.avatar} variant="secondary" language={language} disabled={!child} onPress={() => onNavigate('AvatarSettings')} />
        <ActionButton testID="nav-account" title={t.account} variant="secondary" language={language} onPress={() => onNavigate('AccountSettings')} />
        <ActionButton testID="nav-logout" title={t.logout} variant="tertiary" language={language} onPress={handleLogout} />
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.lg },
  flip: { flexDirection: 'row-reverse' },
  greeting: { color: colors.text },
  pinSuccess: { padding: spacing.md, borderRadius: radius.input, backgroundColor: colors.privacyBackground },
  pinSuccessText: { color: colors.success },
  alertCard: {
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.childCard,
    gap: spacing.sm,
    ...shadows.card,
  },
  alertHeading: { color: colors.clayDark },
  alertBody: { color: colors.text },
  alertActions: { gap: spacing.xs },
  card: { padding: spacing.lg, borderRadius: radius.card, backgroundColor: colors.card, gap: spacing.sm, ...shadows.card },
  syncRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  syncInfo: { flex: 1, gap: spacing.xs },
  syncTitle: { color: colors.text },
  syncPill: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.surface },
  syncPillText: { color: colors.success },
  muted: { color: colors.textMuted },
  helperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  helperRowRtl: { flexDirection: 'row-reverse' },
  helperTitle: { flex: 1, color: colors.text },
  actions: { gap: spacing.sm },
});
