import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ParentAlerts from '../m07_intervention/alerts/ParentAlerts';
import ActionButton from '../../components/ActionButton';
import LanguageToggle from '../../components/LanguageToggle';
import ParentIcon from '../../components/ParentIcon';
import { ProfileName } from '../../components/ParentPage';
import ScreenHeader from '../../components/ScreenHeader';
import ToggleSwitch from '../../components/ToggleSwitch';
import { useAuth } from '../../context/AuthContext';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useLanguage, useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, shadows, spacing, textStyle } from '../../theme';
import * as defaultHelper from '../m03_games/helperStore';
import ChildSyncCard from '../m08_sync/ChildSyncCard';
import GoalReviewNotice from './GoalReviewNotice';
import PortalActions from './PortalActions';
import PortalProfiles from './PortalProfiles';
import { PORTAL_TEXT } from './portalText';
import { SETUP_TEXT } from './setupText';

const illustration = require('../../assets/welcome/grow.png');
const SpeechCheckCard = __DEV__ ? require('../m04_speech_ai/deviceCheck/SpeechCheckCard').default : null;

/**
 * Parent Portal hub (UI-8, BR-19). Reached after Parent PIN verification.
 */
export default function ParentPortalScreen({
  focused = true, onBack, onNavigate, onResumeSetup, onSyncNow, syncStatus,
  openAlertId, onAlertOpened, pinNotice, consentNotice, savedNotice, language: languageProp, helper = defaultHelper,
}) {
  const language = useScreenLanguage(languageProp);
  const { setLanguage } = useLanguage();
  const t = PORTAL_TEXT[language];
  const { guardian, profiles, logout } = useAuth();
  const { child, setChild, clearChildren } = useChildProfile();
  const [helperOn, setHelperOn] = useState(false);

  const childId = child?._id;
  const [showNotice, setShowNotice] = useState(Boolean(pinNotice || consentNotice || savedNotice));
  useEffect(() => {
    if (!pinNotice && !consentNotice && !savedNotice) return undefined;
    setShowNotice(true);
    const timer = setTimeout(() => setShowNotice(false), 6000);
    return () => clearTimeout(timer);
  }, [pinNotice, consentNotice, savedNotice]);
  const noticeId = savedNotice ? 'parent-edit-success' : consentNotice ? 'consent-success' : 'parent-pin-success';
  const warning = savedNotice?.kind === 'cleanup' || savedNotice?.kind === 'cache';
  let notice = t.pinNotices[pinNotice];
  if (consentNotice) {
    const enabledMessage = onResumeSetup ? SETUP_TEXT[language].pending : t.permissionsSaved;
    notice = consentNotice.childId === childId && (consentNotice.enabled ? enabledMessage : t.permissionsOff);
  }
  if (savedNotice) {
    const removed = savedNotice.kind === 'removed' || savedNotice.kind === 'cleanup';
    notice = (removed || savedNotice.childId === childId) && t.saved[savedNotice.kind];
  }

  useEffect(() => {
    let active = true;
    setHelperOn(false);
    Promise.resolve(helper.getHelperMode?.(childId)).then((on) => { if (active) setHelperOn(on === true); }).catch(() => {});
    return () => { active = false; };
  }, [childId, helper]);
  const toggleHelper = (on) => {
    setHelperOn(on);
    Promise.resolve(helper.setHelperMode(childId, on)).catch(() => setHelperOn(!on)); // a failed save shows the old value again
  };

  const handleLogout = () => {
    clearChildren();
    logout();
  };

  return (
    <ParentPortalView
      language={language}
      onLanguageChange={setLanguage}
      name={guardian?.name}
      profiles={profiles || []}
      child={child}
      onSelect={setChild}
      onNavigate={onNavigate}
      onBack={onBack}
      onLogout={handleLogout}
      notice={showNotice && notice && (
        <View testID={noticeId} style={[styles.notice, language === 'ur' && styles.flip]}>
          <ParentIcon name={warning ? 'retry' : 'check'} color={warning ? colors.error : colors.success} />
          <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.noticeText]}>{notice}</Text>
        </View>
      )}
      syncCard={childId ? (
        <ChildSyncCard key={childId} childId={childId} language={language} onSyncNow={onSyncNow} syncStatus={syncStatus} />
      ) : null}>
        {focused && profiles?.length > 0 && <ParentAlerts key={guardian?.id} guardianId={guardian?.id} profiles={profiles}
          language={language} phase={syncStatus?.phase} onSync={onSyncNow}
          openAlertId={openAlertId} onAlertOpened={onAlertOpened}
          onView={(profile, breakId) => { setChild(profile); onNavigate('Dashboard', { breakId }); }}
          onSetup={() => onNavigate('ParentNotifications')} />}
        {onResumeSetup && <View style={styles.alertCard}>
          <ProfileName language={language}>{child?.name}</ProfileName>
          <Text style={[textStyle('body', language), styles.alertBody]}>{SETUP_TEXT[language].pending}</Text>
          <ActionButton testID="setup-resume" title={SETUP_TEXT[language].resume}
            language={language} variant="brand" onPress={onResumeSetup} />
        </View>}
        {focused && childId && !onResumeSetup && <GoalReviewNotice key={childId} childId={childId}
          childLanguage={child.language} language={language} syncing={syncStatus?.phase === 'syncing'}
          onReview={() => onNavigate('Goals')} />}
        {child && (
          <View testID="helper-card" style={styles.helperCard}>
            <View style={[styles.helperRow, language === 'ur' && styles.flip]}>
              <Text style={[textStyle('labelLg', language), styles.helperTitle]}>{t.helperTitle}</Text>
              <ToggleSwitch testID="helper-switch" label={t.helperTitle} value={helperOn} onValueChange={toggleHelper} />
            </View>
            <Text style={[textStyle('body', language), styles.helperBody]}>{t.helperBody}</Text>
          </View>
        )}
        {SpeechCheckCard && focused && childId && !onResumeSetup &&
          <SpeechCheckCard key={childId + child.language} language={language} />}
    </ParentPortalView>
  );
}

export function ParentPortalView({
  language, onLanguageChange, name, profiles, child, onSelect, onNavigate, onBack, onLogout, syncCard, notice, children,
}) {
  const { width, fontScale } = useWindowDimensions();
  const t = PORTAL_TEXT[language];
  const rtl = language === 'ur';
  const firstName = name?.trim().split(/\s+/)[0];
  const script = /[\u0600-\u06FF]/.test(firstName) ? 'ur' : 'en';
  const stacked = width / fontScale < 310;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.frame}>
        <ScreenHeader portal title={t.title} onBack={onBack} language={language}
          right={<LanguageToggle compact language={language} onChange={onLanguageChange} />} />
        {notice}
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.welcome, rtl && styles.flip, stacked && styles.stack]}>
            <View style={[styles.greeting, stacked && styles.wide]}>
              <Text style={[textStyle(firstName ? 'bodyLg' : 'headlineMd', language), styles.intro]}>
                {firstName ? t.welcome : t.hello}
              </Text>
              {!!firstName && (
                <Text style={[textStyle('display', script), styles.name, rtl ? styles.right : styles.left]}>
                  {firstName}
                </Text>
              )}
            </View>
            <Image source={illustration} accessible={false} fadeDuration={0} resizeMode="contain"
              style={[styles.family, rtl && styles.mirror]} />
          </View>
          <View style={styles.body}>
            <View pointerEvents="none" style={styles.skyEdge} />
            {children}
            <PortalProfiles profiles={profiles} child={child} onSelect={onSelect} language={language}
              onAdd={() => onNavigate('ChildProfile')} onManage={(id) => onNavigate('ManageChild', { childId: id })} />
            <PortalActions childId={child?._id} onNavigate={onNavigate} onLogout={onLogout}
              language={language} syncCard={syncCard} />
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.portalSky },
  frame: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  content: { flexGrow: 1 },
  flip: { flexDirection: 'row-reverse' },
  welcome: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.screen,
    paddingTop: spacing.xs, paddingBottom: 12, gap: spacing.sm },
  stack: { flexDirection: 'column' },
  greeting: { flex: 1, gap: spacing.xs },
  wide: { flex: 0, width: '100%' },
  intro: { color: colors.brand },
  name: { color: colors.brandInk },
  left: { textAlign: 'left' },
  right: { textAlign: 'right' },
  family: { width: '44%', aspectRatio: 1, maxWidth: 160 },
  mirror: { transform: [{ scaleX: -1 }] },
  body: { flexGrow: 1, gap: spacing.md, paddingBottom: spacing.lg, paddingHorizontal: spacing.screen,
    backgroundColor: colors.portalPage },
  skyEdge: { position: 'absolute', left: 0, right: 0, top: 0, height: spacing.lg, backgroundColor: colors.portalSky },
  notice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: 12,
    marginHorizontal: spacing.screen, borderRadius: radius.input, backgroundColor: colors.welcomeMint },
  noticeText: { flex: 1, color: colors.success },
  alertCard: {
    padding: spacing.md,
    borderRadius: radius.bubble,
    backgroundColor: colors.welcomeApricot,
    gap: spacing.sm,
    ...shadows.card,
  },
  alertBody: { color: colors.text },
  helperCard: { padding: spacing.md, borderRadius: radius.bubble, backgroundColor: colors.card, gap: spacing.sm, ...shadows.card },
  helperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  helperTitle: { flex: 1, color: colors.brandInk },
  helperBody: { color: colors.welcomeBody },
});
