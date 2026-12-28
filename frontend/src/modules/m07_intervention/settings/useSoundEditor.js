import { useEffect, useRef, useState } from 'react';
import { useScreenInFront } from '../../../navigation/useScreenInFront';
import { saveBreakSound } from './soundPreference';
import useSavedSound from './useSavedSound';
import useSoundPreview from './useSoundPreview';

export default function useSoundEditor(childId, onSaved, player) {
  const saved = useSavedSound(childId);
  const [draft, setDraft] = useState(null);
  const [phase, setPhase] = useState('ready');
  const inFront = useScreenInFront();
  const preview = useSoundPreview(inFront, player);
  const session = useRef(null);
  const selected = draft ?? saved.sound;
  const canSave = !!selected && !saved.failed && selected !== saved.sound && phase !== 'saving';

  useEffect(() => {
    if (!inFront) return undefined;
    session.current = { busy: false };
    return () => { session.current = null; };
  }, [childId, inFront]);

  function select(sound) {
    if (!session.current || session.current.busy) return;
    if (preview.sound !== sound) preview.stop();
    setDraft(sound);
    setPhase('ready');
  }

  async function save() {
    const current = session.current;
    if (!current || current.busy || !canSave) return;
    current.busy = true;
    preview.stop();
    setPhase('saving');
    try {
      await saveBreakSound(childId, selected.id);
    } catch {
      if (session.current === current) {
        current.busy = false;
        setPhase('failed');
      }
      return;
    }
    if (session.current !== current) return;
    current.busy = false;
    setPhase('ready');
    onSaved?.(childId);
  }

  return { saved, selected, select, preview, save, canSave, saving: phase === 'saving', saveFailed: phase === 'failed' };
}
