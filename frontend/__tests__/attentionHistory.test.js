import { createAttentionHistory } from '../src/modules/m05_vision_ai/attentionHistory';
import { attentionPeriod } from '../src/modules/m09_dashboard/attentionStats';
import { attentionMode, attentionPayload, commonMode } from '../../backend/src/shared/attentionPolicy';
import { sessionDurationMs } from '../../backend/src/shared/practiceHistory';
import { loadConsent } from '../src/modules/m01_onboarding/consentStore';
import { saveAttention, getAttentionHistory, pendingAttention } from '../src/modules/m05_vision_ai/attentionStore';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../src/modules/m01_onboarding/consentStore', () => ({ loadConsent: jest.fn() }));

const consent = { childId: 'a', audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true, version: 1 };
const row = { monitoredMs: 4500, reliableMs: 3750, turns: 1, waves: 1, pauses: 0 };

test('a measurement gap, multiple faces and manual pauses cannot create false attention events', () => {
  const tracker = createAttentionHistory();
  const face = (at, yaw, action) => tracker.sample({ at, quality: 'single', yaw }, action);
  face(0, 35);
  face(500, 35);
  tracker.sample({ at: 750, quality: 'multiple' });
  face(1000, 35);
  face(1500, 35);
  face(5000, 0);
  face(5500, 0);
  face(5750, 32);
  face(6250, 32);
  expect(tracker.finish()).toEqual({
    monitoredMs: 2750, reliableMs: 2250, at: 6250, turns: 2, waves: 0, pauses: 0,
  });
});

test('a long continuous turn has only one wave and one attention pause', () => {
  const tracker = createAttentionHistory();
  for (let at = 0; at <= 12000; at += 250) {
    tracker.sample({ at, quality: 'single', yaw: 40 }, at === 2500 ? 'wave' : at === 12000 ? 'pause' : 'away');
  }
  expect(tracker.finish()).toMatchObject({ turns: 1, waves: 1, pauses: 1, reliableMs: 12000 });
});

test('previous mood consent never enables attention history or sharing', () => {
  const local = { ...consent, attentionMode: 'local' };
  const sync = { ...consent, attentionMode: 'sync' };
  expect(attentionMode(consent)).toBe('off');
  expect(commonMode(local, sync)).toBe('local');
  expect(commonMode(sync, { ...sync, cameraAllowed: false })).toBe('off');
});

test('phone-only totals stay local across opt-in and a withdrawal blocks pending totals', async () => {
  const storage = new Map();
  AsyncStorage.getItem.mockImplementation(async (key) => storage.get(key) ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => storage.set(key, value));
  const local = { ...consent, attentionMode: 'local' };
  const sync = { ...consent, attentionMode: 'sync', version: 2 };
  loadConsent.mockResolvedValue(local);
  await saveAttention('a', { ...row, at: Date.now() }, local);
  loadConsent.mockResolvedValue(sync);
  await saveAttention('a', { ...row, at: Date.now(), frame: 'discard' }, sync);
  expect(await getAttentionHistory('a')).toHaveLength(2);
  expect(await getAttentionHistory('b')).toEqual([]);
  const pending = await pendingAttention('a');
  expect(pending).toHaveLength(1);
  expect(pending[0]).not.toHaveProperty('frame');
  expect(attentionPayload(pending[0])).not.toHaveProperty('pending');
  loadConsent.mockResolvedValue({ ...consent, version: 3 });
  expect(await pendingAttention('a')).toEqual([]);
  expect(await saveAttention('a', { ...row, at: Date.now() }, sync)).toBe(false);
});

test('local days and seven-day blocks exclude future timestamps and old segments', () => {
  const date = (day) => new Date(2026, 11, day, 12).getTime();
  const rows = [1, 15, 22, 28, 29].map((day) => ({
    ...row, at: date(day), childId: 'a', clientId: String(day), consentVersion: 1,
  }));
  expect(attentionPeriod(rows, false, date(28)).totals.turns).toBe(2);
  expect(attentionPeriod(rows, true, date(28)).points.map((week) => week.turns)).toEqual([1, 0, 1, 2]);
});

test('breathing and pause time cannot meet a practice goal', () => {
  expect(sessionDurationMs({ startedAt: 1000, endedAt: 61000, pausedMs: 24000 })).toBe(36000);
  expect(sessionDurationMs({ startedAt: 1000, endedAt: 61000 })).toBe(60000);
});
