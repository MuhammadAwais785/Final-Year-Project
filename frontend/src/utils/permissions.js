import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { AudioManager } from 'react-native-audio-api';

/**
 * Asks the phone for microphone / camera permission (HI-1, HI-2).
 * Returns 'granted', 'denied' (can ask again) or 'blocked' (only phone Settings can change it).
 * Only the parent form requests permissions. Games check them silently.
 */
const RATIONALE = {
  microphone: {
    title: 'Microphone',
    message: "The speech games listen to your child's words. Voice is processed only on this phone and never uploaded.",
  },
  camera: {
    title: 'Camera',
    message: 'The Doctor can wave when your child turns away during play. Camera images stay on this phone and are never saved or uploaded.',
  },
};

let pendingRequests = 0;
export const isPermissionRequestActive = () => pendingRequests > 0;

async function request(permission, rationale) {
  if (Platform.OS !== 'android') return 'denied';
  pendingRequests += 1;
  try {
    const result = await PermissionsAndroid.request(permission, { ...rationale, buttonPositive: 'OK' });
    if (result === PermissionsAndroid.RESULTS.GRANTED) return 'granted';
    if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return 'blocked';
    return 'denied';
  } finally {
    pendingRequests -= 1;
  }
}

export async function requestMicrophone() {
  if (Platform.OS === 'ios') {
    return (await AudioManager.requestRecordingPermissions()) === 'Granted' ? 'granted' : 'blocked';
  }
  return request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, RATIONALE.microphone);
}

export async function requestNotifications(rationale) {
  if (Platform.OS !== 'android' || Platform.Version < 33) return 'granted';
  const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  return await PermissionsAndroid.check(permission) ? 'granted' : request(permission, rationale);
}

export async function hasMicrophonePermission() {
  if (Platform.OS === 'ios') return (await AudioManager.checkRecordingPermissions()) === 'Granted';
  return Platform.OS === 'android' && PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
}

export async function requestCamera() {
  if (Platform.OS === 'ios') {
    return (await NativeModules.CameraPermission?.requestAccess()) === true ? 'granted' : 'blocked';
  }
  return request(PermissionsAndroid.PERMISSIONS.CAMERA, RATIONALE.camera);
}

export async function hasCameraPermission() {
  if (Platform.OS === 'ios') return (await NativeModules.CameraPermission?.hasAccess()) === true;
  return Platform.OS === 'android' && PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
}
