import { useEffect, useState } from 'react';
import * as avatarStore from './avatarStore';

// Never display the previous child's settings while the next record loads.
export function useAvatar(childId, store = avatarStore) {
  const [snapshot, setSnapshot] = useState(() => ({
    childId, store, value: store.peekAvatar?.(childId) || avatarStore.DEFAULT_AVATAR,
  }));
  useEffect(() => {
    let active = true;
    const update = (value) => {
      if (!active || !value) return;
      setSnapshot((last) => last.childId === childId && last.store === store && last.value === value
        ? last : { childId, store, value });
    };
    const unsubscribe = store.subscribeAvatar?.(childId, update);
    const cached = store.peekAvatar?.(childId);
    if (cached) update(cached);
    else Promise.resolve(store.getAvatar(childId)).then(update).catch(() => update(avatarStore.DEFAULT_AVATAR));
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [childId, store]);

  if (snapshot.childId === childId && snapshot.store === store) return snapshot.value;
  return store.peekAvatar?.(childId) || avatarStore.DEFAULT_AVATAR;
}
