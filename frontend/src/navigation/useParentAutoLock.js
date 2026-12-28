import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter, Keyboard, Platform } from 'react-native';
import { isPermissionRequestActive } from '../utils/permissions';

const IDLE_MS = 5 * 60 * 1000;
const isProtected = (routes) => routes?.some(({ name }) => name === 'ParentPortal' || name === 'ResetPin');

// The portal remains in the stack beneath Reports, Consent, Settings and other parent pages.
// A fresh navigator also discards partially entered PINs and password-reset forms.
export default function useParentAutoLock(guardianId, hasPin) {
  const navigationRef = useRef(null);
  const [lock, setLock] = useState(null);
  const arm = useRef(null);
  const recordActivity = useCallback(() => {
    arm.current?.();
    return false; // Never capture the responder from inputs or scrolling.
  }, []);

  useEffect(() => {
    if (!guardianId) {
      setLock(null);
      return undefined;
    }
    let timer;
    const lockParent = (hidden = true) => {
      clearTimeout(timer);
      const routes = navigationRef.current?.getRootState()?.routes;
      if (!routes) return;
      const protectedArea = isProtected(routes);
      if (!protectedArea && !routes.some(({ name }) => name === 'Pin')) return;

      Keyboard.dismiss();
      setLock((previous) => ({
        guardianId,
        generation: (previous?.generation || 0) + 1,
        hidden,
        verifyOnly: protectedArea || Boolean(hasPin),
      }));
    };
    arm.current = () => {
      clearTimeout(timer);
      if (isProtected(navigationRef.current?.getRootState()?.routes)) {
        timer = setTimeout(() => lockParent(false), IDLE_MS);
      }
    };
    recordActivity();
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
      ? DeviceEventEmitter.addListener('silentScreenActivityStopped', () => lockParent())
      : null;
    return () => {
      arm.current = null;
      clearTimeout(timer);
      subscription.remove();
      stopped?.remove();
    };
  }, [guardianId, hasPin, recordActivity]);

  const current = lock?.guardianId === guardianId ? lock : null;
  return {
    navigationRef, recordActivity,
    hidden: current?.hidden,
    // Even if background and active are batched together the old navigation history is discarded.
    navigationKey: current?.generation || 0,
    initialState: current ? {
      index: 1,
      routes: [{ name: 'Home' }, { name: 'Pin', params: { autoLocked: current.verifyOnly } }],
    } : undefined,
  };
}
