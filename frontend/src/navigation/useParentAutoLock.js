import { useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter, Keyboard, Platform } from 'react-native';
import { isPermissionRequestActive } from '../utils/permissions';

// The portal remains in the stack beneath Reports, Consent, Settings and other parent pages.
// A fresh navigator also discards partially entered PINs and password-reset forms.
export default function useParentAutoLock(guardianId, hasPin) {
  const navigationRef = useRef(null);
  const [lock, setLock] = useState(null);

  useEffect(() => {
    if (!guardianId) {
      setLock(null);
      return undefined;
    }
    const lockParent = () => {
      const routes = navigationRef.current?.getRootState()?.routes;
      if (!routes) return;
      const protectedArea = routes.some(({ name }) => name === 'ParentPortal' || name === 'ResetPin');
      if (!protectedArea && !routes.some(({ name }) => name === 'Pin')) return;

      Keyboard.dismiss();
      setLock((previous) => ({
        guardianId,
        generation: (previous?.generation || 0) + 1,
        hidden: true,
        verifyOnly: protectedArea || Boolean(hasPin),
      }));
    };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setLock((previous) => previous?.hidden ? { ...previous, hidden: false } : previous);
      } else if (state === 'background') {
        // A permission prompt can pause Android without hiding the app. In this one
        // case MainActivity.onStop distinguishes leaving the app from answering it.
        const route = navigationRef.current?.getCurrentRoute()?.name;
        const inConsent = ['Consent', 'GuidedSetup', 'ParentNotifications'].includes(route);
        if (Platform.OS === 'android' && inConsent && isPermissionRequestActive()) return;
        lockParent();
      }
    });
    const stopped = Platform.OS === 'android'
      ? DeviceEventEmitter.addListener('silentScreenActivityStopped', lockParent)
      : null;
    return () => {
      subscription.remove();
      stopped?.remove();
    };
  }, [guardianId, hasPin]);

  const current = lock?.guardianId === guardianId ? lock : null;
  return {
    navigationRef,
    hidden: current?.hidden,
    // Even if background and active are batched together the old navigation history is discarded.
    navigationKey: current?.generation || 0,
    initialState: current ? {
      index: 1,
      routes: [{ name: 'Home' }, { name: 'Pin', params: { autoLocked: current.verifyOnly } }],
    } : undefined,
  };
}
