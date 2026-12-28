import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getPracticeHistory } from '../m03_games/sessionStore';
import { savePreferences } from './difficultyStore';
import { difficultySettings } from './learningSnapshot';

export default function useDifficulty({ _id: id, age, language }) {
  const [snapshot, setSnapshot] = useState(null);
  const [draft, setDraft] = useState({});
  const [phase, setPhase] = useState('loading');
  const [request, retry] = useState(0);
  const visit = useRef(null);

  useFocusEffect(useCallback(() => {
    const current = { saving: false };
    visit.current = current;
    setPhase('loading');
    setSnapshot(null);
    getPracticeHistory(id).then((history) => difficultySettings({ _id: id, age, language }, history))
      .then((data) => {
        if (visit.current !== current) return;
        setSnapshot(data);
        setDraft(data.preferences);
        setPhase('ready');
      }).catch(() => { if (visit.current === current) setPhase('error'); });
    return () => { visit.current = null; };
  }, [id, age, language, request]));

  const change = (activity, level) => {
    if (!snapshot || visit.current?.saving || (level && !snapshot.plans[activity].unlocked.includes(level))) return;
    setDraft((previous) => ({ ...previous, [activity]: level }));
    setPhase('ready');
  };
  const changed = snapshot && Object.keys(snapshot.plans).some((activity) =>
    (snapshot.preferences[activity] ?? null) !== (draft[activity] ?? null));

  const save = async () => {
    const current = visit.current;
    if (phase !== 'pin' || !current || current.saving || !changed) return;
    current.saving = true;
    setPhase('saving');
    try {
      const preferences = await savePreferences(id, draft, snapshot.plans);
      if (visit.current !== current) return;
      setSnapshot({ ...snapshot, preferences });
      setPhase('saved');
    } catch {
      if (visit.current === current) setPhase('failed');
    } finally {
      current.saving = false;
    }
  };
  return {
    snapshot, phase, draft, change, save, changed, reload: () => retry((value) => value + 1),
    confirm: () => { if (changed && !visit.current?.saving) setPhase('pin'); },
    cancel: () => setPhase('ready'),
  };
}
