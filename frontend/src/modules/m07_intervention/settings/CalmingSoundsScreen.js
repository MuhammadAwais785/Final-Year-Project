import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ActionButton from '../../../components/ActionButton';
import { FieldError } from '../../../components/FieldText';
import ParentIcon from '../../../components/ParentIcon';
import ParentPage, { ParentCard, ParentIntro, ParentLoading, ProfileName } from '../../../components/ParentPage';
import StoryPicture from '../../../components/StoryPicture';
import { useChildProfile } from '../../../context/ChildProfileContext';
import { useScreenLanguage } from '../../../context/LanguageContext';
import { colors, radius, spacing, textStyle, touch } from '../../../theme';
import { SOUNDS } from '../calmSounds';
import { SOUND_SETTINGS_TEXT } from './soundSettingsText';
import useSoundEditor from './useSoundEditor';

export default function CalmingSoundsScreen({ onBack, onSaved, player, language: languageProp }) {
  const language = useScreenLanguage(languageProp);
  const { child } = useChildProfile();
  const t = SOUND_SETTINGS_TEXT[language];
  return <ParentPage title={t.title} language={language} onBack={onBack}>
    {child?._id
      ? <SoundEditor key={child._id} child={child} language={language} onSaved={onSaved} player={player} />
      : <ParentCard><FieldError language={language}>{t.selectChild}</FieldError></ParentCard>}
  </ParentPage>;
}

function SoundEditor({ child, language, onSaved, player }) {
  const t = SOUND_SETTINGS_TEXT[language];
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 350;
  const { saved, selected, select, preview, save, canSave, saving, saveFailed } = useSoundEditor(child._id, onSaved, player);
  if (!saved.sound || saved.failed) {
    return <ParentLoading language={language} error={saved.failed && t.loadFailed} onRetry={saved.retry} />;
  }

  return <>
    <ParentIntro icon="child" language={language}>
      <ProfileName language={language}>{child.name}</ProfileName>
      <Text style={[textStyle('label', language), styles.body]}>{t.intro}</Text>
    </ParentIntro>
    <ParentCard title={t.library} icon="speaker" language={language}>
      <Text style={[textStyle('body', language), styles.body]}>{t.hint}</Text>
      {SOUNDS.map((sound) => <SoundRow key={sound.id} language={language} sound={sound} stacked={stacked}
        current={saved.sound === sound} selected={selected === sound} disabled={saving} onSelect={select}
        preview={preview} />)}
      <FieldError language={language}>{saveFailed && t.saveFailed}</FieldError>
      <ActionButton testID="save-break-sound" title={saving ? t.saving : t.save}
        variant="brand" language={language} onPress={save} disabled={!canSave} />
    </ParentCard>
  </>;
}

function SoundRow({ sound, language, stacked, current, selected, disabled, onSelect, preview }) {
  const t = SOUND_SETTINGS_TEXT[language];
  const name = sound[language];
  const rtl = language === 'ur';
  const listening = preview.sound === sound;
  return <View style={styles.group}>
    <View style={[styles.row, rtl && styles.rtl, stacked && styles.stacked, selected && styles.selected]}>
      <Pressable testID={`select-break-${sound.id}`} accessibilityRole="radio" disabled={disabled}
        accessibilityState={{ checked: selected, disabled }} accessibilityLabel={current ? `${name}. ${t.current}` : name}
        onPress={() => onSelect(sound)}
        style={({ pressed }) => [styles.option, !stacked && styles.grow, rtl && styles.rtl, pressed && styles.pressed]}>
        <View style={[styles.radio, selected && styles.checked]}>
          {selected && <ParentIcon name="check" color={colors.card} size={15} />}
        </View>
        <StoryPicture name={sound.icon} size={40} />
        <View style={styles.grow}>
          <Text style={[textStyle('label', language), styles.name]}>{name}</Text>
          {current && <Text style={[textStyle('labelSm', language), styles.caption]}>{t.current}</Text>}
        </View>
      </Pressable>
      <Pressable testID={`preview-break-${sound.id}`} accessibilityRole="button" disabled={disabled}
        accessibilityLabel={listening ? t.stopLabel(name) : t.previewLabel(name)}
        accessibilityState={{ disabled, busy: listening && preview.loading }}
        onPress={() => preview.toggle(sound)}
        style={({ pressed }) => [styles.preview, rtl && styles.rtl, listening && styles.listening, pressed && styles.pressed]}>
        {listening && preview.loading ? <ActivityIndicator color={colors.card} size="small" /> :
          <ParentIcon name={listening ? 'pause' : 'play'} size={16} color={listening ? colors.card : colors.brand} />}
        <Text style={[textStyle('labelSm', language), styles.caption, listening && styles.white]}>
          {listening ? t.stop : t.play}
        </Text>
      </Pressable>
    </View>
    {preview.failed === sound && <FieldError language={language}>{t.previewFailed}</FieldError>}
  </View>;
}

const styles = StyleSheet.create({
  body: { color: colors.welcomeBody },
  group: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.input, gap: spacing.sm,
    padding: spacing.sm, borderWidth: 1, borderColor: colors.portalLine },
  selected: { backgroundColor: colors.welcomeMint, borderColor: colors.brand },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  rtl: { flexDirection: 'row-reverse' },
  option: { flexDirection: 'row', gap: spacing.sm, minHeight: touch.parent, alignItems: 'center' },
  grow: { flex: 1 },
  radio: { width: 21, height: 21, borderRadius: 11, borderColor: colors.pinOutline, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: colors.brand, borderColor: colors.brand },
  name: { color: colors.brandInk },
  caption: { color: colors.brand, flexShrink: 1 },
  preview: { minHeight: touch.parent, paddingHorizontal: spacing.sm, borderRadius: radius.input,
    backgroundColor: colors.portalSky, alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: spacing.xs },
  listening: { backgroundColor: colors.brand },
  white: { color: colors.card },
  pressed: { opacity: 0.72 },
});
