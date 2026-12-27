import { useCallback, useEffect, useState } from 'react';
import { soundIdsForAge, soundItem } from './soundContent';

// One optional practice round on this device. Never restore a previous
// family's selection after logout, a profile switch or a language change.
export default function useSoundFocus(guardianId, child) {
  const [selection, setSelection] = useState(null);
  const owner = guardianId && child?._id
    ? JSON.stringify([guardianId, child._id, child.language, child.age]) : null;
  useEffect(() => { setSelection(null); }, [owner]);
  const select = useCallback((id) => {
    setSelection(owner && id ? { owner, id } : null);
  }, [owner]);
  const target = owner && selection?.owner === owner ? soundItem(selection.id) : null;
  const eligible = (id, level) => Boolean(owner && soundItem(id)?.level <= level &&
    soundIdsForAge([id], child.age).length);
  return { target, select, eligible, language: child?.language === 'ur' ? 'ur' : 'en' };
}
