import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ActionButton from '../../components/ActionButton';
import { FieldError } from '../../components/FieldText';
import ParentIcon from '../../components/ParentIcon';
import ParentPage, { ParentCard, ParentLoading } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { colors, radius, spacing, textStyle } from '../../theme';
import {
  canStartNewBaseline, createBaseline, currentTaskId, MAX_ATTEMPTS, progressPercent, recordSaid, recordSkip, recordTryAgain,
} from './baseline';
import BaselinePicture from './BaselinePicture';
import { BASELINE_CHECKLIST } from './baselineChecklist';
import { BASELINE_TEXT } from './baselineText';
import { loadInProgress, saveBaseline } from './baselineStore';
import { RESULT_TEXT } from './baselineResultText';
import BaselineResults from './BaselineResultView';
import useBaselineHistory from './useBaselineHistory';

/**
 * Baseline check (UI-04, FR-2, BR-5, BR-6; design: baseline_screening).
 * The parent asks the child to name each object and taps what happened. Progress is saved
 * after every tap, so "Save and continue later" (or closing the app) resumes at the same task.
 */
export default function BaselineScreen({ childId, checklist = BASELINE_CHECKLIST, onComplete, onExit, onBack, now = Date.now, language: uiLanguage }) {
  const ui = useScreenLanguage(uiLanguage); // the parent's screen language
  const { child } = useChildProfile();
  const id = childId ?? child?._id;
  const profile = child?._id === id ? child : null;
  return <Screening key={id} id={id} name={profile?.name} checklist={checklist} now={now} ui={ui}
    language={profile?.language === 'ur' ? 'ur' : 'en'} onBack={onBack} onComplete={onComplete} onExit={onExit} />;
}

function Screening({ id, name, checklist, now, language, ui, onComplete, onExit, onBack }) {
  const t = BASELINE_TEXT[ui];
  const flip = ui === 'ur' && styles.flip;
  const { history, error, retry } = useBaselineHistory(id);
  const [baseline, setBaseline] = useState(null);
  const [open, setOpen] = useState(undefined);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setLoadError(false);
    loadInProgress(id).then((record) => {
      if (active) setOpen(record?.checklistVersion === checklist.version ? record : null);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; mounted.current = false; };
  }, [id, checklist.version, reload]);

  const latest = history?.[0];
  const eligible = canStartNewBaseline(latest, now());
  const draft = open && eligible && !history?.some((item) => item.baselineId === open.baselineId) &&
    (!latest || Date.parse(open.startedAt) > Date.parse(latest.completedAt)) ? open : null;

  // The first visit opens the activity immediately. Later visits keep results available
  // even when the next screening is due or the parent has a saved draft.
  useEffect(() => {
    if (id && history?.length === 0 && open !== undefined && !baseline) {
      setBaseline(draft || createBaseline(id, checklist, now()));
    }
  }, [id, history, open, draft, baseline, checklist, now]);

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
    setBaseline(next);
    if (next.status === 'complete') onComplete?.(next);
  };

  const page = { title: t.title, language: ui, onBack };
  const retryLoad = () => { retry(); setReload((n) => n + 1); };
  if (!history || open === undefined || loadError || !id) return <ParentPage {...page}>
    <ParentLoading language={ui} error={(error || loadError || !id) && t.loadFailed} onRetry={retryLoad} />
  </ParentPage>;

  if (latest && (!baseline || !eligible || baseline.status === 'complete')) {
    return <ParentPage key="results" title={RESULT_TEXT[ui].title} language={ui} onBack={onBack}>
      <BaselineResults history={history} name={name} language={ui} wordLanguage={language} checklist={checklist}
        resume={!!draft} onDone={onBack}
        onStart={eligible ? () => setBaseline(draft || createBaseline(id, checklist, now())) : undefined} />
    </ParentPage>;
  }

  const task = baseline && checklist.tasks.find((x) => x.id === currentTaskId(baseline));
  if (!task) return <ParentPage {...page}>
    <ParentLoading language={ui} error={baseline && t.loadFailed} onRetry={retryLoad} />
  </ParentPage>;

  const percent = progressPercent(baseline);
  const taskLabel = t.task(baseline.responses.length + 1, baseline.taskIds.length);
  const retryLabel = baseline.attempts === MAX_ATTEMPTS ? t.lastAttempt : t.tryAgain;
  return <ParentPage key="questions" {...page}>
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
  </ParentPage>;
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
