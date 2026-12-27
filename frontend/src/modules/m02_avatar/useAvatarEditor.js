import { useEffect, useRef, useState } from 'react';
import { DEFAULT_APPEARANCE } from '../../utils/constants';
import { DEFAULT_AVATAR } from './avatarStore';
import { validateAvatar } from './validateAvatar';

// A legacy name-only edit must leave the remote wardrobe alone. Only an
// explicit Reset or a wardrobe edit supplies an appearance for that record.
const draftOf = (saved) => ({ ...DEFAULT_AVATAR, ...saved, name: saved?.name || '' });

export default function useAvatarEditor({ childId, language, store, onSaved }) {
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState(null);
  const [phase, setPhase] = useState('loading');
  const [submitted, setSubmitted] = useState(false);
  const [resetShown, setResetShown] = useState(false);
  const session = useRef(null);

  useEffect(() => {
    const editor = { busy: false };
    session.current = editor;
    setPhase('loading');
    setSubmitted(false);
    setResetShown(false);
    async function load() {
      try {
        const saved = await store.loadSavedAvatar(childId);
        if (session.current !== editor) return;
        setDraft(draftOf(saved));
        setPhase('ready');
      } catch {
        if (session.current === editor) setPhase('loadFailed');
      }
    }
    load();
    return () => { session.current = null; };
  }, [childId, store, attempt]);

  // Resolve messages at render time so changing UI language updates errors too.
  const validation = draft && validateAvatar(draft, language);
  const errors = validation?.errors || {};
  const change = (update, reset = false) => {
    if (!session.current || session.current.busy) return;
    setDraft(update);
    setPhase('ready');
    setResetShown(reset);
    if (reset) setSubmitted(false);
  };

  const save = async () => {
    const editor = session.current;
    if (!editor || editor.busy || !validation) return;
    if (!validation.ok) {
      setSubmitted(true);
      return;
    }
    // The ref also covers a second tap before React can disable Save.
    editor.busy = true;
    setPhase('saving');
    let saved;
    try {
      saved = await store.saveAvatar(childId, validation.value);
    } catch {
      if (session.current === editor) setPhase('saveFailed');
      return;
    } finally {
      editor.busy = false;
    }
    if (session.current !== editor) return;
    setPhase('ready');
    setResetShown(false);
    onSaved?.(saved);
  };

  return {
    draft, phase, resetShown, save,
    conflict: errors.appearance,
    errors: submitted ? errors : {},
    retry: () => setAttempt((n) => n + 1),
    edit: (field) => (value) => change((last) => ({ ...last, [field]: value })),
    reset: () => change(draftOf({ appearance: DEFAULT_APPEARANCE }), true),
  };
}
