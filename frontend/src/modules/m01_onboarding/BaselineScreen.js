import React, { useEffect, useMemo, useState } from 'react';
import ParentPage, { ParentLoading } from '../../components/ParentPage';
import { useChildProfile } from '../../context/ChildProfileContext';
import { useScreenLanguage } from '../../context/LanguageContext';
import { canStartNewBaseline, createBaseline } from './baseline';
import { BASELINE_CHECKLIST } from './baselineChecklist';
import { BASELINE_TEXT } from './baselineText';
import { loadInProgress } from './baselineStore';
import { RESULT_TEXT } from './baselineResultText';
import { SETUP_TEXT } from './setupText';
import BaselineResults from './BaselineResultView';
import ManualChecklist from './ManualChecklist';
import SpeechScreening from './SpeechScreening';
import { speechChecklist, speechLanguage } from './speechChecklist';
import useBaselineHistory from './useBaselineHistory';

export default function BaselineScreen({ childId, language: uiLanguage, checklist, ...props }) {
  const ui = useScreenLanguage(uiLanguage);
  const { child } = useChildProfile();
  const id = childId ?? child?._id;
  const profile = child?._id === id ? child : null;
  const language = profile?.language === 'ur' ? 'ur' : 'en';
  const current = useMemo(() => checklist || speechChecklist(language), [checklist, language]);
  return <Screening key={id} id={id} name={profile?.name} checklist={current} ui={ui} language={language} {...props} />;
}

function Screening({ id, name, checklist, now = Date.now, language, ui, onComplete, onExit, onBack,
  progress, onContinue, continueLabel, services }) {
  const t = BASELINE_TEXT[ui];
  const { history, error, retry } = useBaselineHistory(id);
  const [record, setRecord] = useState(null);
  const [open, setOpen] = useState(undefined);
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const page = { title: t.title, language: ui, onBack };

  useEffect(() => {
    let active = true;
    loadInProgress(id).then((draft) => {
      if (active) setOpen(draft);
    }).catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [id, reload]);

  const latest = history?.[0];
  const eligible = canStartNewBaseline(latest, now());
  const draft = open && eligible && !history?.some((item) => item.baselineId === open.baselineId) &&
    (!latest || Date.parse(open.startedAt) > Date.parse(latest.completedAt)) ? open : null;
  const start = () => setRecord(draft || createBaseline(id, checklist, now()));

  useEffect(() => {
    if (id && history?.length === 0 && open !== undefined && !record && !loadError) {
      setRecord(draft || createBaseline(id, checklist, now()));
    }
  }, [id, history, open, draft, record, checklist, now, loadError]);

  if (!history || open === undefined || loadError || !id) return <ParentPage {...page}>
    <ParentLoading language={ui} error={(error || loadError || !id) && t.loadFailed}
      onRetry={() => { setLoadError(false); setReload((n) => n + 1); retry(); }} />
  </ParentPage>;

  // A history notification can arrive before the last write has cleaned up the draft.
  const finishing = record && latest?.baselineId === record.baselineId && record.status !== 'complete';
  if (latest && !finishing && (!record || !eligible || record.status === 'complete')) {
    const resultLanguage = speechLanguage(latest);
    return <ParentPage key="results" title={RESULT_TEXT[ui].title} language={ui} onBack={onBack}>
      {progress}
      <BaselineResults history={history} name={name} language={ui} wordLanguage={resultLanguage || language}
        checklist={resultLanguage ? speechChecklist(resultLanguage) : checklist}
        resume={!!draft} onDone={onContinue || onBack} doneLabel={onContinue ? continueLabel || SETUP_TEXT[ui].goals : undefined}
        onStart={eligible ? start : undefined} />
    </ParentPage>;
  }

  const onSaved = (next) => {
    setRecord(next);
    if (next.status === 'complete') onComplete?.(next);
  };
  const common = { record, ui, now, onSaved, onExit: onExit || onBack };
  const manual = record?.checklistVersion === BASELINE_CHECKLIST.version ? BASELINE_CHECKLIST : checklist;
  return <ParentPage key="questions" {...page}>
    {progress}
    {!record ? <ParentLoading language={ui} /> : speechLanguage(record)
      ? <SpeechScreening {...common} services={services} />
      : <ManualChecklist {...common} language={language} checklist={manual} />}
  </ParentPage>;
}
