import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentIcon from '../../components/ParentIcon';
import { ParentCard } from '../../components/ParentPage';
import StoryPicture from '../../components/StoryPicture';
import Waveform from '../../components/Waveform';
import { colors, radius, spacing, textStyle } from '../../theme';
import ChildDoctor from '../m02_avatar/ChildDoctor';
import { captureGesture } from '../m02_avatar/doctorMotion';
import { MAX_ATTEMPTS, progressPercent } from './baseline';
import { BASELINE_TEXT } from './baselineText';
import { CONSENT_TEXT } from './consentText';
import { promptLine } from './speechChecklist';
import { SPEECH_TEXT } from './speechScreeningText';
import useBaselineSession from './useBaselineSession';

function Question({ childId, task, language, phase }) {
  const listening = phase === 'listening';
  const prompt = promptLine(task, language);
  const image = task.section === 'naming' ? task.item.id : task.section === 'repeat' ? 'listen' : 'microphone';
  return <View style={styles.question}>
    <View style={[styles.line, styles.art, language === 'ur' && styles.flip]}>
      <ChildDoctor childId={childId} size={104} language={language}
        gesture={captureGesture(phase)} speaking={phase === 'speaking'} />
      <StoryPicture testID="screening-art" name={image} size={144} />
    </View>
    <Text style={[textStyle('headlineSm', language), styles.ink, styles.center]}>{prompt}</Text>
    {listening && <View testID="screening-listening" style={[styles.line, styles.listening, language === 'ur' && styles.flip]}>
      <ParentIcon name="mic" />
      <Text accessibilityLiveRegion="polite" style={[textStyle('labelLg', language), styles.ink]}>{SPEECH_TEXT[language].listening}</Text>
      <Waveform active />
    </View>}
  </View>;
}

export default function SpeechScreening(props) {
  const { record, ui } = props;
  const { task, language, phase, notice, start, skip, later, pause } = useBaselineSession(props);
  const t = SPEECH_TEXT[ui];
  const b = BASELINE_TEXT[ui];
  const permission = CONSENT_TEXT[ui];
  const flip = ui === 'ur' && styles.flip;
  const first = !record.responses.length && record.attempts === 1;
  const idle = phase === 'ready' || phase === 'manual';
  const failed = phase === 'saveFailed';
  const busy = !idle && !failed;
  const label = b.task(record.responses.length + 1, record.taskIds.length);
  const percent = progressPercent(record);
  const problem = failed ? t.saveFailed : notice === 'engine' ? t.engine
    : permission[notice] || permission.messages[notice];
  const action = failed ? t.saveRetry : phase === 'manual' ? t.listen : notice === 'paused' ? t.restart
    : record.attempts > 1 ? t.retry : first ? t.begin : t.next;
  const info = phase === 'manual' ? t.manual : notice ? t[notice] : first && t.intro;
  if (!task) return <FieldError language={ui}>{b.loadFailed}</FieldError>;

  return <>
    <View style={styles.heading}>
      <View style={[styles.line, flip]}>
        <Text style={[textStyle('labelLg', ui), styles.title]}>{t[task.section]}</Text>
        <Text style={[textStyle('label', ui), styles.ink]}>{label}</Text>
      </View>
      <View style={[styles.track, flip]} accessible accessibilityRole="progressbar"
        accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: percent }}>
        <View style={[styles.bar, { width: `${percent}%` }]} />
      </View>
      <Text style={[textStyle('labelSm', ui), styles.body]}>{b.attempt(record.attempts, MAX_ATTEMPTS)}</Text>
    </View>
    <ParentCard>
      <Question childId={record.childId} task={task} language={language} phase={phase} />
      {busy && phase !== 'listening' && <View style={[styles.line, flip]}>
        <ActivityIndicator color={colors.brand} />
        <Text accessibilityLiveRegion="polite" style={[textStyle('label', ui), styles.title]}>{t[phase]}</Text>
      </View>}
      {!!info && !problem && idle && <View style={[styles.tip, notice === 'said' && styles.success]}>
        <Text accessibilityLiveRegion="polite" style={[textStyle('label', ui), styles.ink]}>{info}</Text>
      </View>}
      <FieldError language={ui}>{problem}</FieldError>
      {busy ? <ActionButton testID="pause-capture" language={ui} disabled={phase === 'saving'} variant="soft"
        title={phase === 'listening' ? t.stop : t.pause} onPress={() => pause('paused')} />
        : <ActionButton testID="screening-start" title={action} variant="brand" language={ui}
          leading={<ParentIcon name={failed ? 'retry' : phase === 'manual' ? 'mic' : 'speaker'} color={colors.card} />}
          onPress={start} />}
      {idle && !problem && <ActionButton testID="skip" title={b.skip} variant="quiet" language={ui} onPress={skip} />}
    </ParentCard>
    {first && <Text style={[textStyle('labelSm', ui), styles.body]}>{t.privacy}</Text>}
    <ActionButton testID="save-later" title={b.later} language={ui} variant="soft"
      disabled={failed || phase === 'saving'} leading={<ParentIcon name="pause" />} onPress={later} />
  </>;
}

const styles = StyleSheet.create({
  heading: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  flip: { flexDirection: 'row-reverse' },
  title: { flexGrow: 1, flexBasis: 130, color: colors.brandInk },
  track: { height: 8, backgroundColor: colors.portalLine, borderRadius: radius.pill, flexDirection: 'row' },
  bar: { backgroundColor: colors.brand, borderRadius: radius.pill },
  question: { alignItems: 'center', gap: 12 },
  art: { justifyContent: 'center' },
  listening: { backgroundColor: colors.portalSky, padding: 12, justifyContent: 'center', borderRadius: radius.input },
  tip: { backgroundColor: colors.portalSky, borderRadius: radius.input, padding: 12 },
  success: { backgroundColor: colors.welcomeMint },
  body: { color: colors.welcomeBody },
  ink: { color: colors.brandInk },
  center: { textAlign: 'center' },
});
