import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeEventEmitter, NativeModules } from 'react-native';
import { saveConsent } from '../src/modules/m01_onboarding/consentStore';
import { createAttentionController } from '../src/modules/m02_avatar/attentionController';
import { createAttentionSession } from '../src/modules/m02_avatar/attentionSession';
import { MAX_SAMPLE_GAP } from '../src/modules/m05_vision_ai/cameraAdapter';
import { subscribeHeadPose } from '../src/modules/m05_vision_ai/headPoseSource';
import {
  getAttentionHistory, pendingAttention, removeAttentionHistory, saveAttention,
} from '../src/modules/m05_vision_ai/attentionStore';
import { syncChildSessions } from '../src/modules/m08_sync/syncService';
import { attentionPeriod, readAttention } from '../src/modules/m09_dashboard/attentionStats';

jest.mock('../src/utils/permissions', () => ({ hasCameraPermission: async () => true }));

const camera = { start: jest.fn(), stop: jest.fn(), addListener: jest.fn(), removeListeners: jest.fn() };
const childId = 'kid';
const choices = { audioLocalAllowed: true, cameraAllowed: true, attentionMode: 'sync' };
const totals = { monitoredMs: 12000, reliableMs: 12000, turns: 1, waves: 1, pauses: 1 };
const storage = new Map();
let receive;
let stop;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  storage.clear();
  AsyncStorage.getItem.mockImplementation(async (key) => storage.get(key) ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => storage.set(key, value));
  AsyncStorage.removeItem.mockImplementation(async (key) => storage.delete(key));
  NativeModules.AttentionCamera = camera;
  jest.spyOn(NativeEventEmitter.prototype, 'addListener').mockImplementation((name, callback) => {
    if (name === 'SilentScreenHeadPose') receive = callback;
    return { remove: jest.fn() };
  });
});

afterEach(() => {
  stop?.();
  stop = null;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function beginGame() {
  const game = {
    childId, receptive: true, canPause: () => true, canSpeak: () => false, voice: { speaking: false },
    onCue: jest.fn(), onPause: jest.fn(() => stop()),
  };
  const doctor = createAttentionSession({
    childId, getGame: () => game, controller: createAttentionController(MAX_SAMPLE_GAP),
    setGesture: jest.fn(), setInviting: jest.fn(),
  });
  const onIndicators = jest.fn();
  const unsubscribe = subscribeHeadPose(childId, {
    onSample: doctor.onSample, onReset: doctor.interrupt, onStatus: jest.fn(), onIndicators,
  });
  stop = () => { doctor.close(); unsubscribe(); };
  await jest.advanceTimersByTimeAsync(0);
  const [token] = camera.start.mock.calls[0];
  const emit = () => receive({ token, at: Date.now(), faceState: 'single', yaw: 40, smile: 0, frame: 'private' });
  return { ...game, onIndicators, emit };
}

test('a sustained turn survives synchronous pause, offline retry and duplicate acknowledgement', async () => {
  await saveConsent(childId, choices);
  const game = await beginGame();
  for (let i = 0; i <= 48; i++) {
    game.emit();
    jest.advanceTimersByTime(250);
  }
  expect(game.onCue).toHaveBeenCalledTimes(1);
  expect(game.onPause).toHaveBeenCalledTimes(1);
  expect(game.onIndicators).not.toHaveBeenCalled();
  expect(camera.stop).toHaveBeenCalledTimes(1);
  const rows = await pendingAttention(childId);
  const expected = { ...totals, childId, consentVersion: 1, at: Date.now() - 250, clientId: expect.any(String) };
  expect(rows).toEqual([{ ...expected, pending: true }]);
  const postSync = jest.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: {} }).mockResolvedValueOnce({ data: { syncedAttentionSummaries: 0 } });
  const sync = () => syncChildSessions(childId, { postSync });
  await expect(sync()).rejects.toThrow('offline');
  await expect(sync()).rejects.toThrow('acknowledgement');
  expect(await pendingAttention(childId)).toEqual(rows);
  await expect(sync()).resolves.toMatchObject({ acknowledgedAttention: 1 });
  expect(postSync.mock.calls[0][0]).toEqual({ sessions: [], attempts: [], attentionSummaries: [expected] });
  expect(postSync.mock.calls[2][0]).toEqual(postSync.mock.calls[0][0]);
  expect(await pendingAttention(childId)).toEqual([]);
  const dashboard = await readAttention(childId);
  expect(attentionPeriod(dashboard.rows, false).totals).toEqual(totals);
});

test('fractional iOS capture times produce integer durations in phone-only history', async () => {
  await saveConsent(childId, { ...choices, attentionMode: 'local' });
  await beginGame();
  const [token] = camera.start.mock.calls[0];
  const start = Date.now() - 10;
  receive({ token, at: start + 0.25, faceState: 'single', yaw: 0 });
  jest.advanceTimersByTime(500);
  receive({ token, at: start + 500.75, faceState: 'single', yaw: 0 });
  stop();
  expect(await getAttentionHistory(childId)).toEqual([expect.objectContaining({
    at: start + 500, monitoredMs: 500, reliableMs: 500, pending: false,
  })]);
  const postSync = jest.fn();
  await syncChildSessions(childId, { postSync });
  expect(postSync).not.toHaveBeenCalled();
});

test('withdrawing permission mid-game stops the camera and discards the open segment', async () => {
  await saveConsent(childId, choices);
  const game = await beginGame();
  game.emit();
  jest.advanceTimersByTime(500);
  game.emit();
  await saveConsent(childId, { ...choices, cameraAllowed: false });
  await jest.advanceTimersByTimeAsync(0);
  game.emit();
  expect(camera.stop).toHaveBeenCalledTimes(1);
  expect(await getAttentionHistory(childId)).toEqual([]);
  expect(await readAttention(childId)).toMatchObject({ camera: 'off', mode: 'off', rows: [] });
});

test('a delayed upload acknowledgement cannot recreate history after profile removal', async () => {
  const consent = await saveConsent(childId, choices);
  await saveAttention(childId, { ...totals, at: Date.now() }, consent);
  await syncChildSessions(childId, { postSync: async () => {
    await removeAttentionHistory(childId);
    return { data: { syncedAttentionSummaries: 1 } };
  } });
  expect(storage.has('@silent_screen/attention/' + childId)).toBe(false);
});

test('revoking sync between batches keeps the remaining segment on the phone even after a new opt-in', async () => {
  const consent = await saveConsent(childId, choices);
  const rows = Array.from({ length: 251 }, (_, index) => ({
    ...totals, childId, at: Date.now(), consentVersion: consent.version, clientId: String(index), pending: true,
  }));
  storage.set('@silent_screen/attention/' + childId, JSON.stringify(rows));
  const postSync = jest.fn(async () => {
    await saveConsent(childId, { ...choices, attentionMode: 'local' });
    return { data: { syncedAttentionSummaries: 250 } };
  });
  await expect(syncChildSessions(childId, { postSync })).resolves.toMatchObject({ acknowledgedAttention: 250 });
  expect(postSync).toHaveBeenCalledTimes(1);
  expect(postSync.mock.calls[0][0].attentionSummaries).toHaveLength(250);
  expect((await readAttention(childId)).rows).toHaveLength(251);
  await saveConsent(childId, choices);
  expect(await pendingAttention(childId)).toEqual([]);
});

test('a response received after logout leaves the segment pending for the original account', async () => {
  const consent = await saveConsent(childId, choices);
  await saveAttention(childId, { ...totals, at: Date.now() }, consent);
  let active = true;
  const postSync = async () => {
    active = false;
    return { data: { syncedAttentionSummaries: 1 } };
  };
  await expect(syncChildSessions(childId, { postSync, isActive: () => active })).rejects.toThrow('no longer active');
  expect(await pendingAttention(childId)).toHaveLength(1);
});

test('history that the parent has disabled cannot block regular speech sync', async () => {
  await saveConsent(childId, { ...choices, attentionMode: 'off' });
  storage.set('@silent_screen/attention/' + childId, 'unreadable');
  const record = { childId, clientId: 'speech', pausedMs: 4000 };
  const sessionStore = {
    getUnsynced: async () => ({ sessions: [record], attempts: [] }), markSynced: jest.fn(),
  };
  const postSync = jest.fn(async () => ({ data: { synced: 1 } }));
  await expect(syncChildSessions(childId, { sessionStore, postSync })).resolves.toMatchObject({ synced: 1 });
  expect(postSync).toHaveBeenCalledTimes(1);
  expect(postSync.mock.calls[0][0].sessions[0]).toMatchObject(record);
});
