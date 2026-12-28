import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';
import { readChannel, registerChannel } from '../../../api/interventions';
import { requestNotifications } from '../../../utils/permissions';

const bridge = NativeModules.ParentNotifications;
const registrationKey = '@silent_screen/parent_notification_owner';

export async function channelAvailable() {
  if (!bridge || !(await bridge.isConfigured())) return false;
  const { data } = await readChannel(Platform.OS);
  return data?.configured === true;
}

// Only the parent action may open a system permission dialog. Store no token in JS storage.
export async function connectChannel(guardianId, language, current, rationale) {
  const interactive = !!rationale;
  if (!guardianId || !bridge) return 'unavailable';
  if (!interactive && (await AsyncStorage.getItem(registrationKey)) !== guardianId) return 'idle';
  if (!current()) return 'idle';
  if (interactive && (await requestNotifications(rationale)) !== 'granted') return 'blocked';
  if (!current()) return 'idle';
  const token = await bridge.getToken(interactive);
  if (!current() || !token) return 'idle';
  const { data } = await registerChannel({ token, platform: Platform.OS, language });
  if (!data?.configured) return 'unavailable';
  if (current()) await AsyncStorage.setItem(registrationKey, guardianId);
  return 'connected';
}
