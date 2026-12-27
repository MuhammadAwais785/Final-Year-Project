import { useEffect, useState } from 'react';
import * as avatarStore from './avatarStore';

// Never display the previous child's settings while the next record loads.
export function useAvatar(childId, store = avatarStore) {
  const [snapshot, setSnapshot] = useState(() => ({
    childId, store, value: store.peekAvatar?.(childId) || avatarStore.DEFAULT_AVATAR,
  }));
  useEffect(() => {
    if (!childId) return undefined;
    let active = true;
    const update = (value) => {
      if (!active || !value) return;
      setSnapshot((last) => last.childId === childId && last.store === store && last.value === value
        ? last : { childId, store, value });
    };
    let receivedUpdate = false;
    const unsubscribe = store.subscribeAvatar?.(childId, (value) => {
      receivedUpdate = true;
      update(value);
    });
    const cached = store.peekAvatar?.(childId);
    if (cached) update(cached);
    else {
      // A live Save or profile removal supersedes an older pending read.
      const initial = (value) => { if (!receivedUpdate) update(value); };
      store.getAvatar(childId).then(initial, () => initial(avatarStore.DEFAULT_AVATAR));
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [childId, store]);

  if (snapshot.childId === childId && snapshot.store === store) return snapshot.value;
  return store.peekAvatar?.(childId) || avatarStore.DEFAULT_AVATAR;
}
