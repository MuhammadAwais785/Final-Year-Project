import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentIcon from '../../components/ParentIcon';
import ParentPage, { ParentCard, ParentIntro, ProfileName } from '../../components/ParentPage';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, spacing, textStyle } from '../../theme';
import ChildProfileForm from './ChildProfileForm';
import { CHILD_PROFILE_TEXT } from './childProfileText';
import { PORTAL_TEXT } from './portalText';
import PinScreen from './PinScreen';
import useManageChild from './useManageChild';

function ProfileSummary({ profile, language }) {
  const t = PORTAL_TEXT[language];
  return <ParentIntro language={language} icon="child">
    <ProfileName language={language}>{profile.name}</ProfileName>
    <Text style={[textStyle('label', language), styles.body]}>
      {t.age(profile.age)}  ·  {t.languages[profile.language]}
    </Text>
  </ParentIntro>;
}

function DeleteReview({ editor, language, offline }) {
  const t = CHILD_PROFILE_TEXT[language];
  const { profile, pending, message, busy, move, refresh } = editor;
  return <ParentPage title={t.confirmTitle} language={language} onBack={() => move('edit')}>
    <ProfileSummary profile={profile} language={language} />
    <ParentCard title={t.deleteTitle} danger icon="trash" language={language}>
      <Text style={[textStyle('body', language), styles.body]}>{t.warning}</Text>
      {pending > 0 && <Text accessibilityLiveRegion="polite"
        style={[textStyle('label', language), styles.error]}>{t.pending(pending)}</Text>}
      <FieldError language={language}>{t[message]}</FieldError>
      {message && !offline && <ActionButton testID="refresh-deletion" title={t.refresh}
        language={language} variant="soft" disabled={busy} onPress={refresh} />}
      <ActionButton testID="confirm-child-delete" title={t.confirm} language={language}
        leading={<ParentIcon name="lock" color={colors.onPrimary} />} variant="danger"
        disabled={offline || busy || !!message} onPress={() => move('pin')} />
      <ActionButton testID="cancel-child-delete" title={t.cancel} language={language}
        variant="quiet" disabled={busy} onPress={() => move('edit')} />
    </ParentCard>
  </ParentPage>;
}

export default function ManageChildScreen(props) {
  const language = useScreenLanguage();
  const t = CHILD_PROFILE_TEXT[language];
  const editor = useManageChild(props);
  const { profile, step, move, busy, message, conflict } = editor;
  const { onBack, offline } = props;
  if (!profile || (conflict && !busy)) return <ParentPage title={t.edit} language={language} onBack={onBack}>
    <ParentCard><FieldError language={language}>{t[conflict]}</FieldError></ParentCard>
  </ParentPage>;

  return <View style={styles.screen}>
    <View style={step === 'edit' ? styles.screen : styles.hidden}>
      <ParentPage title={t.edit} language={language} onBack={onBack}>
        <ProfileSummary profile={profile} language={language} />
        <ParentCard>
          <ChildProfileForm initial={profile} language={language} disabled={busy || step !== 'edit'} saveDisabled={offline}
            submitTitle={busy && step === 'edit' ? t.saving : t.changes}
            onChange={editor.clearMessage} onSubmit={editor.save} />
          {message === 'unchanged'
            ? <Text accessibilityLiveRegion="polite" style={[textStyle('label', language), styles.body]}>{t.unchanged}</Text>
            : <FieldError language={language}>{t[message]}</FieldError>}
          {(message === 'changed' || message === 'retry') &&
            <ActionButton title={t.refresh} variant="soft" language={language} disabled={busy} onPress={editor.refresh} />}
        </ParentCard>
        <ParentCard language={language} title={t.deleteTitle} icon="trash" danger>
          <Text style={[textStyle('body', language), styles.body]}>{t.removeNote}</Text>
          <ActionButton testID="review-child-delete" title={t.reviewDelete} variant="soft"
            leading={<ParentIcon name="trash" size={18} color={colors.error} />}
            language={language} disabled={busy || offline} onPress={() => move('review')} />
        </ParentCard>
      </ParentPage>
    </View>
    {step === 'review' && <DeleteReview editor={editor} language={language} offline={offline} />}
    {step === 'pin' && <PinScreen store={editor.confirmation} language={language} verifyOnly
      verifyHint={t.deleteHint(profile.name)} verifyProgress={t.removing} onBack={() => move('review')} />}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
  body: { color: colors.welcomeBody },
  error: { color: colors.error, paddingVertical: spacing.xs },
});
