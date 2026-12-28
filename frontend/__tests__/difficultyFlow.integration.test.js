import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { soundHistory } from '../test-utils/levelHistory';
import { createRound, applyResult } from '../src/modules/m03_games/round';
import { listenForPrompt } from '../src/modules/m03_games/playPrompt';
import { getPracticeHistory, getUnsynced, mergeSyncedSessions, saveSession } from '../src/modules/m03_games/sessionStore';
import { soundItem } from '../src/modules/m03_games/soundContent';
import { readLevel } from '../src/modules/m06_difficulty/nextDifficulty';
import { loadPreferences, removePreferences, savePreferences } from '../src/modules/m06_difficulty/difficultyStore';
import DifficultyScreen from '../src/modules/m06_difficulty/DifficultyScreen';
import { toSyncPayload } from '../src/modules/m08_sync/syncPayload';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));
jest.mock('../src/context/ChildProfileContext', () => ({
  useChildProfile: () => ({ child: { _id: 'c-1', name: 'Ali', age: 5, language: 'en' } }),
}));

const child = { _id: 'c-1', age: 5, language: 'en' };
const activity = 'sound_imitation';
const storage = new Map();
let tree;
beforeEach(() => {
  storage.clear();
  AsyncStorage.getItem.mockImplementation(async (key) => storage.get(key) ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => storage.set(key, value));
  AsyncStorage.removeItem.mockImplementation(async (key) => storage.delete(key));
});
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  tree = null;
});

test('microphone timing survives local save and restore without audio or transcripts', async () => {
  const recognizer = { recognize: jest.fn(async () => ({
    status: 'recognized', score: 100, responseMs: 4200, heard: 'ma', audio: 'private',
  })) };
  let round = createRound(['aa', 'ee', 'oo', 'ma', 'ba', 'pa']);
  for (const [i, id] of round.promptIds.entries()) {
    const answer = await listenForPrompt(recognizer, soundItem(id), 'en', 6000, { policy: { language: 'en' } });
    round = applyResult(round, answer, 101 + i).state;
  }
  expect(recognizer.recognize.mock.calls[0][0]).toMatchObject({ measureResponse: true });
  await saveSession(child._id, { activity, startedAt: 100, endedAt: 200, level: 1, round, partial: false });
  const payload = toSyncPayload(await getUnsynced(child._id));
  expect(payload.attempts[0]).toMatchObject({ responseMs: 4200 });
  expect(JSON.stringify(payload)).not.toMatch(/heard|audio|private|transcript/);
  storage.clear();
  await mergeSyncedSessions(child._id, payload.sessions, payload.attempts);
  await mergeSyncedSessions(child._id, payload.sessions, payload.attempts);
  const next = await readLevel(getPracticeHistory, child, activity);
  expect(next).toMatchObject({ pace: 'gentle', recent: { timed: 6, responseMs: 4200 } });
});

test('a PIN protects manual practice, with automatic progress intact on relaunch', async () => {
  const data = soundHistory();
  await mergeSyncedSessions(child._id, data.sessions, data.attempts);
  const pinStore = { hasPin: async () => true, checkPin: async (value) => value === '1234',
    loadLockState: async () => null, saveLockState: async () => {} };
  await act(async () => { tree = ReactTestRenderer.create(<DifficultyScreen language="en" pinStore={pinStore} />); });
  const byId = (testID) => tree.root.findByProps({ testID });
  const press = async (id) => act(async () => { byId(id).props.onPress(); });
  expect(byId('difficulty-sound_imitation-3').props.disabled).toBe(true);
  await press('difficulty-sound_imitation-1');
  await press('save-difficulty');
  expect(await loadPreferences(child._id)).toEqual({});
  for (const digit of '1234') await press('pin-key-' + digit);
  expect(await loadPreferences(child._id)).toEqual({ [activity]: 1 });
  expect(await loadPreferences('another-child')).toEqual({});
  expect(await readLevel(getPracticeHistory, child, activity)).toMatchObject({
    level: 1, automaticLevel: 2, manualLevel: true,
  });
  await press('difficulty-sound_imitation-auto');
  await press('save-difficulty');
  for (const digit of '1234') await press('pin-key-' + digit);
  expect(await readLevel(getPracticeHistory, child, activity)).toMatchObject({ level: 2, manualLevel: false });
});

test('locked preferences are rejected and deletion clears the child setting', async () => {
  const plans = { [activity]: { unlocked: [1] } };
  expect(() => savePreferences(child._id, { [activity]: 2 }, plans)).toThrow('Locked');
  await savePreferences(child._id, { [activity]: 1 }, plans);
  await removePreferences(child._id);
  expect(await loadPreferences(child._id)).toEqual({});
});
