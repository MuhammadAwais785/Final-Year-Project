import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import SubmitButton from '../../components/SubmitButton';
import ParentPage, { ParentCard, ParentIntro, ParentLoading, ProfileName } from '../../components/ParentPage';
import ToggleSwitch from '../../components/ToggleSwitch';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle } from '../../theme';
import { requestCamera, requestMicrophone } from '../../utils/permissions';
import { CONSENT_TEXT } from './consentText';
import { attentionMode } from '../../../../backend/src/shared/attentionPolicy';
import { DEFAULT_CONSENT, loadConsent, saveConsent } from './consentStore';
import PinScreen from './PinScreen';

// English messages stay exported for tests and callers.
export const MESSAGES = CONSENT_TEXT.en.messages;

function ConsentRow({ language, switchID, icon, title, badge, required = false, description, value, onChange, disabled, hint }) {
  const toggle = <ToggleSwitch testID={switchID} label={title} value={value} onValueChange={onChange} disabled={disabled} />;
  return <ParentCard title={title} action={toggle} icon={icon} language={language} style={styles.card}>
    <View style={[styles.badge, required && styles.required, language === 'ur' && styles.alignRight]}>
      <Text style={[textStyle('labelSm', language), required ? styles.gold : styles.muted]}>{badge}</Text>
    </View>
    <Text style={[textStyle('body', language), styles.muted]}>{description}</Text>
    {hint && <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.hint]}>{hint}</Text>}
  </ParentCard>;
}

/**
 * Consent and permissions (UI-03, FR-10, FR-16, BR-24, design: consent_and_permissions).
 * Speech games require the microphone. Camera access is optional and off by default.
 * Saves a versioned consent record for the child and asks the phone for the matching permissions.
 */
export default function ConsentScreen({ childId, ...props }) {
  const { child } = useChildProfile();
  const id = childId ?? child?._id;
  return <ConsentForm key={id} id={id} name={child?._id === id ? child?.name : null} {...props} />;
}

function ConsentForm({ id, name, onSaved, onBack, language, pinStore, progress }) {
  const lang = useScreenLanguage(language);
  const t = CONSENT_TEXT[lang];
  const [choices, setChoices] = useState(DEFAULT_CONSENT);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setMessage(null);
    loadConsent(id).then((saved) => {
      if (!active) return;
      if (saved) {
        const cameraAllowed = saved.audioLocalAllowed && saved.cameraAllowed;
        setChoices({ audioLocalAllowed: saved.audioLocalAllowed, cameraAllowed, attentionMode: attentionMode(saved),
          derivedSyncAllowed: cameraAllowed && saved.derivedSyncAllowed });
      }
      setLoading(false);
    }).catch(() => {
      if (active) setMessage({ key: 'readFailed' });
    });
    return () => { active = false; mounted.current = false; };
  }, [id, reload]);

  const set = (field) => (value) => {
    if (busy.current || loading) return;
    // Summaries come from the camera, so turning the camera off turns sharing off too (BR-24, BR-25).
    setChoices((previous) => {
      const next = { ...previous, [field]: value };
      if (!next.audioLocalAllowed) next.cameraAllowed = false;
      if (!next.cameraAllowed) {
        next.derivedSyncAllowed = false;
        next.attentionMode = 'off';
      }
      return next;
    });
    setMessage(null);
  };

  const confirm = () => {
    if (busy.current || loading) return;
    if (!id || !pinStore) return setMessage({ key: 'unavailable' });
    setMessage(null);
    setConfirming(true);
  };

  const saveVerified = async () => {
    if (!mounted.current || busy.current || !confirming) return;
    busy.current = true;
    setConfirming(false);
    setSaving(true);
    try {
      if (choices.audioLocalAllowed) {
        const mic = await requestMicrophone();
        if (!mounted.current) return;
        if (mic !== 'granted') {
          setMessage(mic === 'blocked' ? { key: 'micBlocked', settings: true } : { key: 'micDenied' });
          return;
        }
      }
      if (choices.cameraAllowed && (await requestCamera()) !== 'granted') {
        if (!mounted.current) return;
        setChoices((c) => ({ ...c, cameraAllowed: false, derivedSyncAllowed: false, attentionMode: 'off' }));
        setMessage({ key: 'cameraDenied' });
        return;
      }
      if (!mounted.current) return;
      const saved = await saveConsent(id, choices);
      if (mounted.current) onSaved?.(saved);
    } catch {
      if (mounted.current) setMessage({ key: 'saveFailed' });
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  if (confirming) {
    return <PinScreen store={pinStore} language={lang} verifyOnly verifyHint={t.confirmPin}
      onBack={() => setConfirming(false)} onUnlocked={saveVerified} />;
  }

  return <ParentPage title={t.title} onBack={onBack} language={lang}>
    {progress}
    {loading ? <ParentLoading language={lang} error={message && t.messages[message.key]}
      onRetry={() => setReload((n) => n + 1)} /> : <>
      <ParentIntro icon="child" language={lang}>
        <Text style={[textStyle('label', lang), styles.muted]}>{t.heading}</Text>
        <ProfileName language={lang} testID="consent-child">{name}</ProfileName>
        <Text style={[textStyle('label', lang), styles.muted]}>{t.intro}</Text>
      </ParentIntro>
      <ConsentRow language={lang} switchID="consent-microphone" icon="mic" title={t.microphone} badge={t.required}
        required description={t.microphoneInfo} value={choices.audioLocalAllowed} onChange={set('audioLocalAllowed')}
        disabled={saving} hint={!choices.audioLocalAllowed && t.messages.micOff} />
      <ConsentRow language={lang} switchID="consent-camera" icon="camera" title={t.camera} badge={t.optional}
        description={t.cameraInfo} value={choices.cameraAllowed} onChange={set('cameraAllowed')}
        disabled={saving || !choices.audioLocalAllowed} />
      <ConsentRow language={lang} switchID="consent-attention" icon="time" title={t.attention} badge={t.optional}
        description={t.attentionInfo} value={attentionMode(choices) !== 'off'}
        onChange={(on) => set('attentionMode')(on ? 'local' : 'off')} disabled={saving || !choices.cameraAllowed} />
      {attentionMode(choices) !== 'off' && <ConsentRow language={lang} switchID="consent-attention-sync"
        icon="chart" title={t.attentionSync} badge={t.optional} description={t.attentionSyncInfo}
        value={attentionMode(choices) === 'sync'} onChange={(on) => set('attentionMode')(on ? 'sync' : 'local')}
        disabled={saving} />}
      <ConsentRow language={lang} switchID="consent-summaries" icon="chart" title={t.summaries} badge={t.optional}
        description={t.summariesInfo} value={choices.cameraAllowed && choices.derivedSyncAllowed}
        onChange={set('derivedSyncAllowed')} disabled={saving || !choices.cameraAllowed}
        hint={!choices.cameraAllowed && t.summariesNeedCamera} />
      <View style={styles.privacy}>
        <Text style={[textStyle('label', lang), styles.green]}>{t.privacyTitle}</Text>
        <Text style={[textStyle('label', lang), styles.muted]}>{t.privacyInfo}</Text>
      </View>
      {message && <FieldError language={lang}>{t.messages[message.key]}</FieldError>}
      {message?.settings && <ActionButton testID="open-settings" language={lang} variant="soft" title={t.openSettings}
        onPress={() => Linking.openSettings()} />}
      <SubmitButton language={lang} title={saving ? t.saving : t.save} disabled={saving} onPress={confirm} />
    </>}
  </ParentPage>;
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.authSurface, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: spacing.xs },
  required: { backgroundColor: colors.portalSun },
  alignRight: { alignSelf: 'flex-end' },
  muted: { color: colors.welcomeBody },
  gold: { color: colors.portalGold },
  hint: { color: colors.onStar, backgroundColor: colors.welcomeApricot, borderRadius: radius.input, padding: 12 },
  privacy: { gap: spacing.xs, padding: spacing.md, borderRadius: radius.bubble, backgroundColor: colors.welcomeMint },
  green: { color: colors.onMint },
});
