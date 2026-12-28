import { AppState, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { AudioManager } from 'react-native-audio-api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadConsent, restoreConsent, saveConsent } from '../src/modules/m01_onboarding/consentStore';
import { checkChildMicrophone } from '../src/modules/m01_onboarding/microphoneAccess';
import { createWhisperRecognizer } from '../src/modules/m04_speech_ai/whisperEngine';
import { subscribeHeadPose } from '../src/modules/m05_vision_ai/headPoseSource';
import { hasCameraPermission, requestCamera, requestMicrophone } from '../src/utils/permissions';

jest.mock('react-native-audio-api', () => ({
  AudioManager: { requestRecordingPermissions: jest.fn(), checkRecordingPermissions: jest.fn() },
}));

const originalOS = Platform.OS;
const camera = NativeModules.CameraPermission;
const allowed = { audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true };
const flush = () => new Promise((resolve) => setImmediate(resolve));
let check;
let request;
let storage;
beforeEach(() => {
  storage = {};
  AsyncStorage.getItem.mockImplementation(async (key) => storage[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => { storage[key] = value; });
  Platform.OS = 'android';
  check = jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
  request = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
});
afterEach(() => {
  Platform.OS = originalOS;
  NativeModules.CameraPermission = camera;
  jest.restoreAllMocks();
});

test('Whisper cannot start without a valid record for the selected child even when Android would allow it', async () => {
  const record = await saveConsent('other', allowed);
  const getContext = jest.fn();
  const audioStream = { start: jest.fn(), stop: jest.fn() };
  const recognizer = createWhisperRecognizer({ getContext, audioStream });
  for (const value of [null, '{', JSON.stringify(record),
    JSON.stringify({ ...record, childId: 'kid', audioLocalAllowed: 'true' }),
    JSON.stringify({ ...record, childId: 'kid', audioLocalAllowed: false })]) {
    storage['@silent_screen/consent/kid'] = value;
    await expect(recognizer.recognize({ childId: 'kid' })).resolves.toMatchObject({ status: 'inconclusive' });
  }
  expect(check).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  expect(getContext).not.toHaveBeenCalled();
  expect(audioStream.start).not.toHaveBeenCalled();
});

test('offline access uses the child record and a silent device check, including after OS withdrawal', async () => {
  await saveConsent('kid', allowed);
  expect(await checkChildMicrophone('kid')).toBe('granted');
  check.mockResolvedValue(false);
  expect(await checkChildMicrophone('kid')).toBe('phoneBlocked');
  AsyncStorage.getItem.mockRejectedValueOnce(new Error('storage unavailable'));
  expect(await checkChildMicrophone('kid')).toBe('readFailed');
  expect(request).not.toHaveBeenCalled();
});

test('late downloads cannot replace a local withdrawal or grant access to a sibling', async () => {
  const original = await saveConsent('kid', allowed);
  await saveConsent('kid', { audioLocalAllowed: false });
  const remote = { ...original, version: 3 };
  expect(await restoreConsent('kid', remote, original)).toBe(false);
  expect(await restoreConsent('other', remote, null)).toBe(false);
  expect(await loadConsent('other')).toBeNull();
  expect(await checkChildMicrophone('kid')).toBe('consentNeeded');
});

test('the camera reports which permission is missing without asking during play', async () => {
  const previous = AppState.currentState;
  AppState.currentState = 'active';
  const onStatus = jest.fn();
  const stop = subscribeHeadPose('kid', { onReset: jest.fn(), onStatus, onSample: jest.fn() });
  try {
    await flush();
    expect(onStatus).toHaveBeenLastCalledWith('parentOff');
    expect(check).not.toHaveBeenCalled();
    check.mockResolvedValue(false);
    await saveConsent('kid', allowed);
    await flush();
    expect(onStatus).toHaveBeenLastCalledWith('phoneOff');
    expect(request).not.toHaveBeenCalled();
  } finally {
    stop();
    AppState.currentState = previous;
  }
});

test('a late permission check cannot start attention after camera consent is withdrawn', async () => {
  const previous = AppState.currentState;
  const original = NativeModules.AttentionCamera;
  const start = jest.fn();
  NativeModules.AttentionCamera = { start, stop: jest.fn(), addListener: jest.fn(), removeListeners: jest.fn() };
  AppState.currentState = 'active';
  let grant;
  check.mockImplementationOnce(() => new Promise((resolve) => { grant = resolve; }));
  await saveConsent('kid', allowed);
  const stop = subscribeHeadPose('kid', { onReset: jest.fn(), onStatus: jest.fn(), onSample: jest.fn() });
  try {
    await flush();
    await saveConsent('kid', { ...allowed, cameraAllowed: false, derivedSyncAllowed: false });
    grant(true);
    await flush();
    expect(start).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  } finally {
    stop();
    NativeModules.AttentionCamera = original;
    AppState.currentState = previous;
  }
});

test('camera requires device permission and stops when a newer saved record withdraws it', async () => {
  const original = NativeModules.AttentionCamera;
  const cameraModule = { start: jest.fn(), stop: jest.fn(), addListener: jest.fn(), removeListeners: jest.fn() };
  NativeModules.AttentionCamera = cameraModule;
  const local = await saveConsent('kid', allowed);
  check.mockResolvedValue(false);
  const receive = jest.fn();
  const stop = subscribeHeadPose('kid', {
    onSample: jest.fn(), onReset: jest.fn(), onStatus: jest.fn(), onIndicators: receive,
  });
  try {
    await flush();
    expect(cameraModule.start).not.toHaveBeenCalled();
    expect(receive).not.toHaveBeenCalled();
    check.mockResolvedValue(true);
    const granted = await saveConsent('kid', allowed);
    await flush();
    expect(receive).not.toHaveBeenCalled(); // Permission alone is not an observation.
    expect(cameraModule.start).toHaveBeenCalledTimes(1);
    const [token] = cameraModule.start.mock.calls[0];
    await restoreConsent('kid', { ...local, version: 3, cameraAllowed: false, derivedSyncAllowed: false }, granted);
    expect(cameraModule.stop).toHaveBeenCalledWith(token);
    expect(receive).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  } finally {
    stop();
    NativeModules.AttentionCamera = original;
  }
});

test('iOS silent checks and explicit parent requests use separate native methods', async () => {
  Platform.OS = 'ios';
  NativeModules.CameraPermission = { hasAccess: jest.fn(async () => false), requestAccess: jest.fn(async () => true) };
  AudioManager.checkRecordingPermissions.mockResolvedValue('Undetermined');
  AudioManager.requestRecordingPermissions.mockResolvedValue('Granted');
  await saveConsent('kid', allowed);
  expect(await checkChildMicrophone('kid')).toBe('phoneBlocked');
  expect(await hasCameraPermission()).toBe(false);
  expect(AudioManager.requestRecordingPermissions).not.toHaveBeenCalled();
  expect(NativeModules.CameraPermission.requestAccess).not.toHaveBeenCalled();
  expect(await requestMicrophone()).toBe('granted');
  expect(await requestCamera()).toBe('granted');
});
