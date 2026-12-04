import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import OptionPicker from '../../components/OptionPicker';
import ScreenHeader from '../../components/ScreenHeader';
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
  const t = AVATAR_TEXT[language];
  const [name, setName] = useState('');
  const [background, setBackground] = useState(AVATAR.BACKGROUNDS[0]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  const touched = useRef(false); // do not overwrite what the parent already typed with a late load

  useEffect(() => () => { mounted.current = false; }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve(store.getAvatar(childId)).then((saved) => {
      if (!active || touched.current || !saved) return;
      setName(saved.name || '');
      setBackground(saved.background);
    }).catch(() => {});
    return () => { active = false; };
  }, [childId, store]);

  const edit = (setter) => (value) => { touched.current = true; setter(value); setErrors({}); setSaveError(false); };

  const save = async () => {
    if (busy.current) return; // a second tap before React re-renders
    const result = validateAvatar({ name, background }, language);
    if (!result.ok) { setErrors(result.errors); return; }
    busy.current = true;
    setSaving(true);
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

  const options = AVATAR.BACKGROUNDS.map((value) => ({ value, label: t.backgrounds[value] }));
  const previewName = doctorName({ name: name.trim() }, language);

  return <SafeAreaView style={styles.screen}>
    <ScreenHeader title={t.title} onBack={onBack} language={language} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={[textStyle('body', language), styles.muted]}>{t.intro}</Text>
      <View testID="avatar-preview" style={styles.preview}>
        <DoctorAvatar size={160} language={language} name={previewName} background={background} />
      </View>
      <TextField testID="avatar-name-input" label={t.name} language={language} value={name} onChangeText={edit(setName)}
        placeholder={t.namePlaceholder} maxLength={AVATAR.NAME_MAX + 10} autoCorrect={false} error={errors.name} />
      <OptionPicker label={t.background} language={language} options={options} value={background}
        onChange={edit(setBackground)} error={errors.background} wrap />
      <FieldError language={language}>{saveError && t.saveFailed}</FieldError>
      <ActionButton testID="save-avatar" language={language} title={saving ? t.saving : t.save} disabled={saving} onPress={save} />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.parentBackground },
  content: { padding: spacing.screen, gap: spacing.md },
  muted: { color: colors.textMuted },
  preview: { alignItems: 'center', paddingVertical: spacing.sm },
});
