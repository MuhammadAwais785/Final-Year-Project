import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../../components/ActionButton';
import { ProfileName } from '../../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../../theme';
import { PORTAL_TEXT } from '../../m01_onboarding/portalText';
import { activityLabel, BREAK_TEXT, displayTime } from './breakText';
import useParentAlerts from './useParentAlerts';
import { connectChannel } from './notificationChannel';

export default function ParentAlerts({ guardianId, profiles, phase, language, onSync, onView, onSetup, openAlertId, onAlertOpened }) {
  const { rows, groups, dismiss, busy, error, retry } = useParentAlerts(profiles, phase, onSync, openAlertId);
  const handled = useRef(null);
  const t = PORTAL_TEXT[language];
  const copy = BREAK_TEXT[language];
  const body = [textStyle('body', language), styles.text];
  const online = phase !== 'offline';
  useEffect(() => {
    if (!online) return undefined;
    let active = true;
    // Refresh a previously registered phone after token rotation or a language change.
    connectChannel(guardianId, language, () => active).catch(() => {});
    return () => { active = false; };
  }, [guardianId, language, online]);

  // Only resolve an opaque push identifier against records for this signed-in parent after PIN entry.
  useEffect(() => {
    if (!openAlertId || handled.current === openAlertId) return;
    const row = rows.find((item) => item.id === openAlertId && item.recovery === 'persistent');
    const profile = row && profiles.find((item) => item._id === row.childId);
    if (!profile) return;
    handled.current = openAlertId;
    onAlertOpened?.();
    onView(profile, row.clientId);
  }, [openAlertId, rows, profiles, onAlertOpened, onView]);

  return <>
    {error && <View style={styles.card}>
      <Text accessibilityRole="alert" style={body}>{copy[error]}</Text>
      {error === 'error' && <ActionButton variant="quiet" language={language} title={copy.retry} onPress={retry} />}
    </View>}
    {groups.map((group) => {
      const { latest, items } = group;
      const child = profiles.find((profile) => profile._id === latest.childId);
      if (!child) return null;
      const id = latest.id || latest.clientId;
      return <View key={latest.clientId} testID={'gentle-alert-' + id} style={styles.card}>
        <Text accessibilityRole="header" style={[textStyle('label', language), styles.heading]}>{t.alertHeading}</Text>
        <ProfileName language={language}>{child.name}</ProfileName>
        <Text style={body}>{copy.persistent}</Text>
        <Text style={body}>{copy.check}</Text>
        <Text style={body}>{activityLabel(latest.activity, language)} · {displayTime(latest.endedAt, language)}</Text>
        {items.length > 1 && <Text style={body}>{copy.count(items.length)}</Text>}
        <View style={[styles.actions, language === 'ur' && styles.reverse]}>
          <ActionButton testID={'view-alert-' + id} title={t.viewDashboard} variant="soft"
            language={language} onPress={() => onView(child, latest.clientId)} />
          <ActionButton testID={'dismiss-alert-' + id} title={t.dismissAlert} variant="quiet"
            language={language} onPress={() => dismiss(group)} disabled={busy} />
        </View>
        {items.some((row) => !row.alertState || ['in_app', 'failed'].includes(row.alertState)) &&
          <ActionButton title={t.parentNotifications} variant="quiet" language={language} onPress={onSetup} />}
      </View>;
    })}
  </>;
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, borderRadius: radius.bubble, backgroundColor: colors.welcomeApricot, gap: spacing.sm },
  text: { color: colors.text },
  heading: { color: colors.clayDark },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  reverse: { flexDirection: 'row-reverse' },
});
