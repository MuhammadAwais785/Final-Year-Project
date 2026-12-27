import React, { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { appearanceError } from '../../../../backend/src/shared/avatarPolicy';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import OptionPicker from '../../components/OptionPicker';
import ParentPage, { ParentCard, ParentLoading } from '../../components/ParentPage';
import ParentIcon from '../../components/ParentIcon';
import TextField from '../../components/TextField';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, textStyle } from '../../theme';
import { AVATAR, DEFAULT_APPEARANCE } from '../../utils/constants';
import * as avatarStore from './avatarStore';
import { AVATAR_TEXT, doctorName } from './avatarText';
import DoctorPreview from './DoctorPreview';
import DoctorWardrobe from './DoctorWardrobe';
import { validateAvatar } from './validateAvatar';

/**
 * Doctor settings (UC-6, BR-9). A draft belongs to one child and stays local
 * until Save succeeds. Reset changes the preview and follows the same save path.
 * `language` ('en' or 'ur') wins when given, otherwise the shared parent language (UI-8). `store` is injectable for tests.
 */
export default function AvatarSettingsScreen({ language: languageProp, onSaved, onBack, store = avatarStore }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile() || {};
  return <ParentPage title={AVATAR_TEXT[language].title} language={language} onBack={onBack}>
    <AvatarEditor key={child?._id} child={child} store={store} language={language} onSaved={onSaved} />
  </ParentPage>;
}

function AvatarEditor({ child, language, store, onSaved }) {
  const childId = child?._id;
  const t = AVATAR_TEXT[language];
  const [phase, setPhase] = useState('loading');
  const [reload, setReload] = useState(0);
  const [draft, setDraft] = useState(null);
  const [resetShown, setResetShown] = useState(false);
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
      setDraft({ ...avatarStore.DEFAULT_AVATAR, ...saved, name: saved?.name || '' });
      setPhase('ready');
    }).catch(() => { if (active) setPhase('error'); });
    return () => { active = false; mounted.current = false; };
  }, [childId, store, reload]);

  const edit = (field) => (value) => {
    if (busy.current) return;
    setDraft((last) => ({ ...last, [field]: value }));
    setErrors((last) => ({ ...last, [field]: undefined }));
    setSaveError(false);
    setResetShown(false);
  };

  const reset = () => {
    if (busy.current) return;
    setDraft({ name: '', background: avatarStore.DEFAULT_AVATAR.background, appearance: DEFAULT_APPEARANCE });
    setErrors({});
    setSaveError(false);
    setResetShown(true);
  };

  const save = async () => {
    if (busy.current) return; // a second tap before React re-renders
    const result = validateAvatar(draft, language);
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

  const { name, background, appearance = DEFAULT_APPEARANCE } = draft;
  const conflict = appearanceError(appearance);
  const options = AVATAR.BACKGROUNDS.map((value) => ({ value, label: t.backgrounds[value], swatch: colors[value] }));
  const previewName = doctorName({ name: name.trim() }, language);
  return <>
    <DoctorPreview child={child} language={language} name={previewName} background={background} appearance={appearance} />
    <ParentCard>
      <DoctorWardrobe appearance={appearance} language={language} onChange={edit('appearance')}
        disabled={saving} error={conflict && t.errors[conflict]} />
    </ParentCard>
    <ParentCard>
      <TextField outlined editable={!saving} leading={<ParentIcon name="doctor" />} testID="avatar-name-input"
        label={t.name} language={language} value={name} onChangeText={edit('name')} placeholder={t.namePlaceholder}
        maxLength={AVATAR.NAME_MAX + 10} autoCorrect={false} error={errors.name} />
      <OptionPicker label={t.background} language={language} options={options} value={background} disabled={saving}
        onChange={edit('background')} error={errors.background} wrap />
      <ActionButton testID="reset-avatar" title={t.reset} language={language} variant="quiet" disabled={saving}
        leading={<ParentIcon name="retry" />} onPress={reset} />
      {resetShown && <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), { color: colors.brandInk }]}>
        {t.resetHint}
      </Text>}
      <FieldError language={language}>{conflict ? t.fixLook : saveError && t.saveFailed}</FieldError>
      <ActionButton testID="save-avatar" language={language} variant="brand"
        title={saving ? t.saving : t.save} disabled={saving || !!conflict} onPress={save} />
    </ParentCard>
  </>;
}
