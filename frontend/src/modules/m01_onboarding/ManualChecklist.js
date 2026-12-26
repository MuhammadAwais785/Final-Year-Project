import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentIcon from '../../components/ParentIcon';
import { ParentCard } from '../../components/ParentPage';
import { colors, radius, spacing, textStyle } from '../../theme';
import { currentTaskId, MAX_ATTEMPTS, progressPercent, recordSaid, recordSkip, recordTryAgain } from './baseline';
import BaselinePicture from './BaselinePicture';
import { BASELINE_TEXT } from './baselineText';
import { saveBaseline } from './baselineStore';

// Previously started parent checklists keep their original controls and scoring.
export default function ManualChecklist({ record: baseline, checklist, language, ui, now, onSaved, onExit }) {
  const t = BASELINE_TEXT[ui];
  const flip = ui === 'ur' && styles.flip;
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const apply = async (step) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setSaveFailed(false);
    const next = step ? step(baseline, now()) : baseline;
    try {
      await saveBaseline(next);
    } catch {
      if (mounted.current) setSaveFailed(true);
      return;
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
    if (!mounted.current) return;
    if (!step) return onExit?.();
    onSaved(next);
  };
  const task = checklist.tasks.find((x) => x.id === currentTaskId(baseline));
  if (!task) return <FieldError language={ui}>{t.loadFailed}</FieldError>;
  const percent = progressPercent(baseline);
  const taskLabel = t.task(baseline.responses.length + 1, baseline.taskIds.length);
  const retryLabel = baseline.attempts === MAX_ATTEMPTS ? t.lastAttempt : t.tryAgain;
  return <>
    <View style={styles.progress}>
      <View style={[styles.row, flip]}>
        <View style={styles.copy}>
          <Text accessibilityLiveRegion="polite" style={[textStyle('labelLg', ui), styles.title]}>{taskLabel}</Text>
          <Text style={[textStyle('label', ui), styles.muted]}>{t.attempt(baseline.attempts, MAX_ATTEMPTS)}</Text>
        </View>
        <Text style={[textStyle('label'), styles.percent]}>{percent}%</Text>
      </View>
      <View style={[styles.bar, flip]} accessible accessibilityRole="progressbar"
        accessibilityLabel={taskLabel} accessibilityValue={{ min: 0, max: 100, now: percent }}>
        <View style={[styles.fill, { width: `${percent}%` }]} />
      </View>
    </View>
    <ParentCard style={styles.question}>
      <BaselinePicture task={task} />
      <Text style={[textStyle('labelLg', ui), styles.title, styles.center]}>{t.ask}</Text>
      <View style={[styles.row, styles.answer, flip]}>
        <Text style={[textStyle('label', ui), styles.muted]}>{t.answer}:</Text>
        <Text style={[textStyle('labelLg', language), styles.title]}>{task.word[language]}</Text>
      </View>
    </ParentCard>
    <View style={styles.actions}>
      <FieldError language={ui}>{saveFailed && t.saveFailed}</FieldError>
      <ActionButton testID="said" title={t.said} language={ui} variant="brand" disabled={saving}
        leading={<ParentIcon name="check" color={colors.card} />} onPress={() => apply(recordSaid)} />
      <View style={[styles.row, styles.wrap, flip]}>
        <View style={styles.choice}>
          <ActionButton testID="try-again" title={retryLabel} variant="soft" language={ui} disabled={saving}
            leading={<ParentIcon name="retry" size={18} />} onPress={() => apply(recordTryAgain)} />
        </View>
        <View style={styles.choice}>
          <ActionButton testID="skip" title={t.skip} variant="soft" language={ui} disabled={saving}
            leading={<ParentIcon name="skip" size={18} />} onPress={() => apply(recordSkip)} />
        </View>
      </View>
      <ActionButton testID="save-later" title={t.later} variant="quiet" language={ui} disabled={saving}
        leading={<ParentIcon name="pause" size={18} />} onPress={() => apply()} />
    </View>
  </>;
}

const styles = StyleSheet.create({
  progress: { gap: 12, paddingHorizontal: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flip: { flexDirection: 'row-reverse' },
  copy: { flex: 1, gap: spacing.xs },
  title: { color: colors.brandInk },
  muted: { color: colors.welcomeBody },
  center: { textAlign: 'center' },
  percent: { color: colors.brand, backgroundColor: colors.portalSky, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  bar: { flexDirection: 'row', height: 8, borderRadius: radius.pill, backgroundColor: colors.portalLine, overflow: 'hidden' },
  fill: { borderRadius: radius.pill, backgroundColor: colors.brand },
  question: { gap: 12 },
  answer: { alignSelf: 'center', backgroundColor: colors.portalSun, flexWrap: 'wrap', borderRadius: radius.input,
    paddingVertical: spacing.xs, paddingHorizontal: 12 },
  actions: { gap: 10 },
  wrap: { flexWrap: 'wrap' },
  choice: { flexBasis: 124, flexGrow: 1 },
});
