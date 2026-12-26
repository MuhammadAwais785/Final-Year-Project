import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import OptionPicker from '../../components/OptionPicker';
import ParentPage, { ParentCard, ParentLoading } from '../../components/ParentPage';
import ParentIcon from '../../components/ParentIcon';
import TextField from '../../components/TextField';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, spacing, textStyle } from '../../theme';
import { AVATAR } from '../../utils/constants';
import * as avatarStore from './avatarStore';
import { AVATAR_TEXT, doctorName } from './avatarText';
import DoctorAvatar from './DoctorAvatar';
import { validateAvatar } from './validateAvatar';

/**
 * Doctor settings (UC-6, BR-9). A parent picks the Doctor's name and the colour behind him for the active child.
 * Cosmetic only: no game rule, star or progress changes. The preview updates as the parent types and picks.
 * `language` ('en' or 'ur') wins when given, otherwise the shared parent language (UI-8). `store` is injectable for tests.
 */
export default function AvatarSettingsScreen({ language: languageProp, onSaved, onBack, store = avatarStore }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile() || {};
  const childId = child?._id;
  return <ParentPage title={AVATAR_TEXT[language].title} language={language} onBack={onBack}>
    <AvatarEditor key={childId} childId={childId} store={store} language={language} onSaved={onSaved} />
  </ParentPage>;
}

function AvatarEditor({ childId, language, store, onSaved }) {
  const t = AVATAR_TEXT[language];
  const [phase, setPhase] = useState('loading');
  const [reload, setReload] = useState(0);
  const [name, setName] = useState('');
  const [background, setBackground] = useState(AVATAR.BACKGROUNDS[0]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    let active = true;
    mounted.current = true;
    setPhase('loading');
    const read = store.loadSavedAvatar || store.getAvatar;
    read(childId).then((saved) => {
      if (!active) return;
      setName(saved?.name || '');
      setBackground(saved?.background || AVATAR.BACKGROUNDS[0]);
      setPhase('ready');
    }).catch(() => { if (active) setPhase('error'); });
    return () => { active = false; mounted.current = false; };
  }, [childId, store, reload]);

  const edit = (setter) => (value) => { setter(value); setErrors({}); setSaveError(false); };

  const save = async () => {
    if (busy.current) return; // a second tap before React re-renders
    const result = validateAvatar({ name, background }, language);
    if (!result.ok) { setErrors(result.errors); return; }
    busy.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      const saved = await store.saveAvatar(childId, result.value);
      if (mounted.current) onSaved?.(saved);
    } catch {
      if (mounted.current) setSaveError(true);
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  if (phase !== 'ready') return <ParentLoading language={language} error={phase === 'error' && t.loadFailed}
    onRetry={() => setReload((n) => n + 1)} />;

  const options = AVATAR.BACKGROUNDS.map((value) => ({ value, label: t.backgrounds[value], swatch: colors[value] }));
  const previewName = doctorName({ name: name.trim() }, language);
  return <>
    <ParentCard style={styles.preview}>
      <View testID="avatar-preview" style={styles.stage}>
        <DoctorAvatar size={140} language={language} name={previewName} background={background} />
      </View>
      <Text style={[textStyle('label', language), styles.muted]}>{t.intro}</Text>
    </ParentCard>
    <ParentCard>
      <TextField outlined editable={!saving} leading={<ParentIcon name="doctor" />} testID="avatar-name-input"
        label={t.name} language={language} value={name} onChangeText={edit(setName)} placeholder={t.namePlaceholder}
        maxLength={AVATAR.NAME_MAX + 10} autoCorrect={false} error={errors.name} />
      <OptionPicker label={t.background} language={language} options={options} value={background} disabled={saving}
        onChange={edit(setBackground)} error={errors.background} wrap />
      <FieldError language={language}>{saveError && t.saveFailed}</FieldError>
      <ActionButton testID="save-avatar" language={language} variant="brand"
        title={saving ? t.saving : t.save} disabled={saving} onPress={save} />
    </ParentCard>
  </>;
}

const styles = StyleSheet.create({
  preview: { backgroundColor: colors.portalSky, gap: spacing.sm },
  stage: { alignItems: 'center' },
  muted: { color: colors.welcomeBody, textAlign: 'center' },
});
