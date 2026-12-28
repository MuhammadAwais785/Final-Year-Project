import { useCallback, useEffect } from 'react';
import { AppState, DeviceEventEmitter, NativeEventEmitter, NativeModules, Platform } from 'react-native';

const bridge = NativeModules.ParentNotifications;
const validId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// Treat every OS intent as untrusted. Only the PIN gate can open parent screens.
export default function useNotificationOpen(navigationRef, guardianId, blocked) {
  const consume = useCallback(async () => {
    const nav = navigationRef.current;
    if (!guardianId || blocked || !bridge || !nav?.isReady() || AppState.currentState === 'background') return;
    const id = await bridge.consumeTap().catch(() => null);
    if (!validId.test(id) || navigationRef.current !== nav || !nav.isReady()) return;
    const params = { openAlertId: id.toLowerCase() };
    const routes = nav.getRootState()?.routes || [];
    if (routes.some((route) => ['Pin', 'ParentPortal', 'ResetPin'].includes(route.name))) {
      nav.resetRoot({ index: 1, routes: [{ name: 'Home' }, { name: 'Pin', params }] });
    } else {
      // An open game stays mounted and receives its normal blur event.
      nav.navigate('Pin', params);
    }
  }, [navigationRef, guardianId, blocked]);
  useEffect(() => {
    if (!bridge || !guardianId || blocked) return undefined;
    const emitter = Platform.OS === 'ios' ? new NativeEventEmitter(bridge) : DeviceEventEmitter;
    const tap = emitter.addListener('silentScreenParentAlert', consume);
    const state = AppState.addEventListener('change', (next) => { if (next === 'active') consume(); });
    consume();
    return () => { tap.remove(); state.remove(); };
  }, [consume, guardianId, blocked]);
  return consume;
}
