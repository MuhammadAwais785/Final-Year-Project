import React, { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import ParentIcon from '../../components/ParentIcon';
import { ParentCard } from '../../components/ParentPage';
import { colors, spacing, textStyle } from '../../theme';
import { AVATAR_TEXT } from './avatarText';
import DoctorAvatar from './DoctorAvatar';
import { doctorFeedback } from './doctorFeedback';
import { doctorGreeting, greetingPeriod } from './doctorGreeting';
import OfflineVoiceHelp from './OfflineVoiceHelp';
import useVoicePreview from './useVoicePreview';

const PREVIEWS = ['idle', 'wave', 'talk', 'listen', 'think', 'point', 'encourage', 'nod', 'highFive', 'attention'];

function previewLine(gesture, period, language, name) {
  if (gesture === 'wave') return doctorGreeting(period, language, name);
  if (gesture === 'encourage') return doctorFeedback('retry', language, name).message;
  if (gesture === 'highFive') return doctorFeedback('correct', language, name).message;
  return null;
}

// UC-6. The parent controls follow the app language. The Doctor uses the
// child's language and name even while the parent edits the Doctor's name.
export default function DoctorPreview({ child, language, name, background, appearance }) {
  const [{ index, period }, setPreview] = useState({ index: 0, period: null });
  const [failedLook, setFailedLook] = useState(null);
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / fontScale < 340;
  const current = PREVIEWS[index];
  const next = (index + 1) % PREVIEWS.length;
  const advance = () => setPreview({ index: next, period: greetingPeriod(Date.now()) });
  const t = AVATAR_TEXT[language];
  const childLanguage = child?.language === 'ur' ? 'ur' : 'en';
  const line = previewLine(current, period, childLanguage, child?.name);
  const { play, playing, failed } = useVoicePreview(line, childLanguage, { personalized: !!child?.name });
  const greeting = current === 'wave';
  const buttonLabel = greeting ? t.hearGreeting : t.hearFeedback;

  return <ParentCard style={[styles.preview, !stacked && (language === 'ur' ? styles.reverse : styles.row)]}>
    <View testID="avatar-preview" style={[styles.stage, !stacked && styles.column]}>
      <DoctorAvatar size={152} language={childLanguage} name={name} background={background} appearance={appearance}
        onArtworkError={setFailedLook} gesture={current === 'talk' ? 'idle' : current} speaking={current === 'talk' || playing} />
    </View>
    <View style={[styles.controls, !stacked && styles.expand]}>
      {failedLook === appearance && <Text accessibilityRole="alert" style={[textStyle('label', language), styles.sample]}>
        {t.artUnavailable}
      </Text>}
      {line ? <>
        <Text style={[textStyle('body', childLanguage), styles.sample]}>{line}</Text>
        <ActionButton testID={greeting ? 'preview-greeting' : 'preview-feedback'} language={language} variant="brand" disabled={playing}
          title={playing ? t.playing : buttonLabel} onPress={play}
          leading={<ParentIcon name="speaker" color={colors.card} />} />
        {failed && <OfflineVoiceHelp language={language} message={t.noVoice} />}
      </> : <Text style={[textStyle('label', language), styles.muted]}>{t.intro}</Text>}
      <ActionButton testID="preview-gesture" title={t.preview[PREVIEWS[next]]} language={language}
        leading={<ParentIcon name="play" />} variant="quiet" onPress={advance} />
    </View>
  </ParentCard>;
}

const styles = StyleSheet.create({
  preview: { backgroundColor: colors.portalSky, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center' },
  reverse: { flexDirection: 'row-reverse', alignItems: 'center' },
  stage: { alignItems: 'center' },
  column: { width: '43%' },
  controls: { gap: spacing.sm },
  expand: { flex: 1 },
  sample: { color: colors.brandInk, textAlign: 'center' },
  muted: { color: colors.welcomeBody, textAlign: 'center' },
});
