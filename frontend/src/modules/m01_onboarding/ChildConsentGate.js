import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ActionButton from '../../components/ActionButton';
import { useChildProfile } from '../../context/ChildProfileContext';
import { colors, radius, spacing, textStyle } from '../../theme';
import { subscribeConsent } from './consentStore';
import { CONSENT_TEXT } from './consentText';
import { checkChildMicrophone } from './microphoneAccess';

// Mount a fresh gate for each profile so the previous child's result is never reused.
export default function ChildConsentGate(props) {
  const { child } = useChildProfile();
  return <AccessCheck key={child?._id} child={child} {...props} />;
}

function AccessCheck({ child, navigation, children }) {
  const id = child?._id;
  const lang = child?.language === 'ur' ? 'ur' : 'en';
  const t = CONSENT_TEXT[lang];
  const [status, setStatus] = useState('checking');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let generation = 0;
    const check = async () => {
      const request = ++generation;
      const result = await checkChildMicrophone(id);
      if (request === generation) setStatus(result);
    };
    check();
    const unsubscribe = subscribeConsent(id, check);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      generation += 1;
      unsubscribe();
      sub.remove();
    };
  }, [id, retry]);

  if (status === 'granted') return children;
  const checking = status === 'checking';
  const message = status === 'readFailed' ? t.messages.readFailed : t[status];
  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.card} testID="child-permission-notice">
        {checking ? <ActivityIndicator color={colors.primary} /> :
          <Text accessibilityRole="header" style={[textStyle('headlineMd', lang), styles.title]}>{t.permissionNeeded}</Text>}
        <Text accessibilityLiveRegion="polite" style={[textStyle('body', lang), styles.message]}>{message}</Text>
        {!checking && <>
          <ActionButton testID="child-permission-portal" title={t.portal} language={lang}
            onPress={() => navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'Pin' }] })} />
          <ActionButton testID="child-permission-retry" title={t.retry} language={lang} variant="secondary"
            onPress={() => { setStatus('checking'); setRetry((n) => n + 1); }} />
        </>}
        <ActionButton testID="child-permission-home" title={t.backHome} language={lang} variant="tertiary"
          onPress={() => navigation.popTo('Home')} />
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.screen },
  card: { backgroundColor: colors.card, padding: spacing.lg, borderRadius: radius.card, gap: spacing.md },
  title: { color: colors.text, textAlign: 'center' },
  message: { color: colors.textMuted, textAlign: 'center' },
});
