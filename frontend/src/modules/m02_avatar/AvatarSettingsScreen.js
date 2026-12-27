import React from 'react';
import { Text } from 'react-native';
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
import useAvatarEditor from './useAvatarEditor';

/**
 * Doctor settings (UC-6, BR-9). A draft belongs to one child and stays local
 * until Save succeeds. Reset changes the preview and follows the same save path.
 * `language` ('en' or 'ur') wins when given, otherwise the shared parent language (UI-8). `store` is injectable for tests.
 */
export default function AvatarSettingsScreen({ language: languageProp, onSaved, onBack, store = avatarStore }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile() || {};
  return <ParentPage title={AVATAR_TEXT[language].title} language={language} onBack={onBack}>
    {child?._id
      ? <AvatarEditor key={child._id} child={child} store={store} language={language} onSaved={onSaved} />
      : <ParentCard><FieldError language={language}>{AVATAR_TEXT[language].selectChild}</FieldError></ParentCard>}
  </ParentPage>;
}

function AvatarEditor({ child, language, store, onSaved }) {
  const t = AVATAR_TEXT[language];
  const { draft, phase, resetShown, errors, conflict, edit, reset, retry, save } =
    useAvatarEditor({ childId: child._id, language, store, onSaved });

  if (phase === 'loading' || phase === 'loadFailed') {
    return <ParentLoading language={language} error={phase === 'loadFailed' && t.loadFailed} onRetry={retry} />;
  }

  const saving = phase === 'saving';
  const { name, background, appearance = DEFAULT_APPEARANCE } = draft;
  const options = AVATAR.BACKGROUNDS.map((value) => ({ value, label: t.backgrounds[value], swatch: colors[value] }));
  const previewName = doctorName({ name: name.trim() }, language);
  return <>
    <DoctorPreview child={child} language={language} name={previewName} background={background} appearance={appearance} />
    <ParentCard>
      <DoctorWardrobe appearance={appearance} language={language} onChange={edit('appearance')}
        disabled={saving} error={conflict} />
    </ParentCard>
    <ParentCard>
      <TextField outlined editable={!saving} leading={<ParentIcon name="doctor" />} testID="avatar-name-input"
        label={t.name} language={language} value={name} onChangeText={edit('name')} placeholder={t.defaultName}
        maxLength={AVATAR.NAME_MAX + 10} autoCorrect={false} error={errors.name} />
      <OptionPicker label={t.background} language={language} options={options} value={background} disabled={saving}
        onChange={edit('background')} error={errors.background} wrap />
      <ActionButton testID="reset-avatar" title={t.reset} language={language} variant="quiet" disabled={saving}
        leading={<ParentIcon name="retry" />} onPress={reset} />
      {resetShown && <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), { color: colors.brandInk }]}>
        {t.resetHint}
      </Text>}
      <FieldError language={language}>{conflict ? t.fixLook : phase === 'saveFailed' && t.saveFailed}</FieldError>
      <ActionButton testID="save-avatar" language={language} variant="brand"
        title={saving ? t.saving : t.save} disabled={saving || !!conflict} onPress={save} />
    </ParentCard>
  </>;
}
