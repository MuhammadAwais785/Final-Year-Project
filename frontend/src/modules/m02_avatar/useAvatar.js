import { useEffect, useState } from 'react';
import * as avatarStore from './avatarStore';

/**
 * The child's saved Doctor look (UC-6, BR-9) for child screens: the default until it loads, and again if loading fails.
 * `store` is injectable for tests. State is only set when the look differs, so the default case causes no extra render.
 */
export function useAvatar(childId, store = avatarStore) {
  const known = () => store.peekAvatar?.(childId) || avatarStore.DEFAULT_AVATAR;
  const [avatar, setAvatar] = useState(known);

  useEffect(() => {
    let active = true;
    const first = known();
    setAvatar((now) => (now.name === first.name && now.background === first.background ? now : first));
    Promise.resolve(store.getAvatar(childId))
      .then((saved) => {
        if (!active || !saved) return;
        setAvatar((now) => (now.name === saved.name && now.background === saved.background ? now : saved));
      })
      .catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- known() only reads childId and store
  }, [childId, store]);

  return avatar;
}
