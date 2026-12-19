import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveSession, getAttempts } from '../src/modules/m03_games/sessionStore';

// In-memory AsyncStorage (see baseline.test.js).
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = {};
  return {
    getItem: jest.fn(async (k) => store[k] ?? null),
    setItem: jest.fn(async (k, v) => { store[k] = v; }),
    removeItem: jest.fn(async (k) => { delete store[k]; }),
  };
});

test('saved attempts never contain heard text, even if it is passed in (BR-20)', async () => {
  const round = {
    promptIds: ['apple'], results: [], finished: true,
    attemptLog: [{ promptId: 'apple', status: 'recognized', score: 90, hintLevel: 0, at: 5, heard: 'secret-word' }],
  };
  await saveSession('kid', { activity: 'object_naming', startedAt: 1, endedAt: 2, partial: false, round });
  const raw = JSON.stringify(AsyncStorage.setItem.mock.calls);
  expect(raw).not.toContain('secret-word');
  expect(raw).not.toContain('heard');
  if (getAttempts) expect(JSON.stringify(await getAttempts('kid'))).not.toContain('secret-word');
});
