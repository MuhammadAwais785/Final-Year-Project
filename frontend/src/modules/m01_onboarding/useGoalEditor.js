import { useEffect, useRef, useState } from 'react';
import { getPracticeHistory } from '../m03_games/sessionStore';
import { applyNumbers, changeLifecycle, finalizeGoals, toggleTopic } from './goalPlan';
import { validateGoals } from './goals';
import { loadGoalPlan, saveGoals } from './goalsStore';

export default function useGoalEditor(id, age, language, onSaved) {
  const [loadError, setLoadError] = useState(false);
  const [request, setRequest] = useState(0);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setDraft(null);
    setLoadError(false);
    setSaveError(null);
    getPracticeHistory(id)
      .then((history) => loadGoalPlan(id, age, language, { ...history, childId: id }))
      .then((loaded) => { if (active) setDraft(loaded); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; mounted.current = false; };
  }, [id, age, language, request]);

  const edit = (changes) => {
    if (busy.current || saveError === 'stale') return;
    setDraft({ ...draft, ...changes });
    setSaveError(null);
  };
  const replace = (updated) => edit({ goals: draft.goals.map((g) => g.id === updated.id ? updated : g) });
  const lifecycle = (idToChange, action) => {
    const original = draft.previous.get(idToChange).goal;
    // Closing or undoing restores the last saved targets, even if an input is currently blank.
    const source = action === 'renew' ? draft.goals.find((goal) => goal.id === idToChange) : original;
    replace(action === 'undo' ? original : changeLifecycle(source, action, Date.now()));
  };
  const errors = draft ? validateGoals(finalizeGoals(draft)).errors : [];
  const blocked = saving || saveError === 'stale';
  const save = async () => {
    if (!draft || blocked || busy.current || errors.length || draft.review) return;
    const goals = finalizeGoals(draft);
    busy.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await saveGoals(id, goals, { expected: draft.saved });
    } catch (error) {
      if (mounted.current) setSaveError(error.code === 'stale' ? 'stale' : 'saveFailed');
      return;
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
    if (mounted.current) onSaved?.(goals);
  };

  return {
    draft, loadError, saving, saveError, blocked, errors, save, replace, lifecycle,
    reload: () => setRequest((n) => n + 1),
    toggle: (skill) => edit({ goals: toggleTopic(draft, skill, Date.now()) }),
    review: (apply) => edit({ review: false, goals: apply ? applyNumbers(draft) : draft.goals }),
  };
}
