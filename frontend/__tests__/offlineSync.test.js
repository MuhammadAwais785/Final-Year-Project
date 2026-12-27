import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveConsent } from '../src/modules/m01_onboarding/consentStore';
import { fingerprint, getPendingCount } from '../src/modules/m08_sync/pendingSync';
import { syncChildOnboarding, syncChildSessions, syncWithRetry } from '../src/modules/m08_sync/syncService';
import { createSyncScheduler } from '../src/modules/m08_sync/useOfflineSync';

const storage = {};
test('a clothing-only change needs sync and reset matches the existing default', () => {
  const base = { name: null, background: 'none' };
  const defaults = { outfit: 'coat', glasses: false, cap: false, stethoscope: true };
  expect(fingerprint.avatar({ ...base, appearance: defaults })).toBe(fingerprint.avatar(base));
  for (const edit of [{ outfit: 'blue' }, { glasses: true }, { stethoscope: false }]) {
    expect(fingerprint.avatar({ ...base, appearance: { ...defaults, ...edit } })).not.toBe(fingerprint.avatar(base));
  }
});

const put = (key, value) => { storage[`@silent_screen/${key}`] = JSON.stringify(value); };

function seedSessions(n) {
  const sessions = Array.from({ length: n }, (_, i) => ({ childId: 'a', clientId: String(i) }));
  put('sessions/a', { sessions, attempts: sessions.map((s) => ({ sessionClientId: s.clientId })) });
}

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(storage).forEach((key) => delete storage[key]);
  AsyncStorage.getItem.mockImplementation(async (key) => storage[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => { storage[key] = value; });
});

describe('Local queue and acknowledgements', () => {
  test('counts only eligible records belonging to this child, including edits and deleted goals', async () => {
    seedSessions(1);
    put('stress/a', [{ childId: 'a', clientId: 'mood' }]);
    put('breaks/a', [
      { childId: 'a', clientId: 'ordinary', triggerType: 'manual' },
      { childId: 'a', clientId: 'private', triggerType: 'sustained_stress' },
      { childId: 'b', clientId: 'other', triggerType: 'manual' },
    ]);
    expect(await getPendingCount('a')).toBe(3);
    expect(await getPendingCount('b')).toBe(0);
    await saveConsent('a', { audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });
    expect(await getPendingCount('a')).toBe(6);
    await saveConsent('a', { audioLocalAllowed: true, cameraAllowed: false });
    put('goals/a', []);
    put('avatar/a', { name: 'Ali', background: 'none' });
    put('baseline/a/completed', { childId: 'a', baselineId: 'b1', completedAt: 1 });
    put('baseline/a/in_progress', { childId: 'a', baselineId: 'b2', attempts: 1 });
    expect(await getPendingCount('a')).toBe(8);
    const api = {
      saveChildConsent: async (id, consent) => ({ data: { consent } }),
      saveChildGoals: jest.fn(async (id, goals) => ({ data: { goals } })),
      saveChildBaseline: async (id, baseline) => ({ data: { baseline } }),
      getChildAvatar: jest.fn(),
      saveChildAvatar: async (childId, avatar) => ({ data: { childId, avatar } }),
    };
    await syncChildOnboarding('a', { api });
    expect(api.saveChildGoals).toHaveBeenCalledWith('a', []);
    expect(await getPendingCount('a')).toBe(3);
  });

  test('keeps attempts with sessions across batches and retains a failed tail for replay', async () => {
    seedSessions(251);
    const postSync = jest.fn()
      .mockResolvedValueOnce({ data: { synced: 250, syncedAttempts: 250 } })
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ data: { synced: 0, syncedAttempts: 0 } });
    await expect(syncChildSessions('a', { postSync })).rejects.toThrow('Network Error');
    const [first, second] = postSync.mock.calls.map(([body]) => body);
    expect(first.sessions).toHaveLength(250);
    expect(first.attempts.map((a) => a.sessionClientId)).toEqual(first.sessions.map((s) => s.clientId));
    expect(second.sessions.map((s) => s.clientId)).toEqual(['250']);
    expect(await getPendingCount('a')).toBe(2);
    await syncChildSessions('a', { postSync });
    expect(postSync.mock.calls[2][0]).toEqual(second);
    expect(await getPendingCount('a')).toBe(0);
  });

  test('a missing acknowledgement or a late response after logout keeps records pending', async () => {
    seedSessions(1);
    await expect(syncChildSessions('a', { postSync: async () => ({ data: {} }) })).rejects.toThrow(/acknowledgement/);
    await expect(syncChildSessions('a', { postSync: async () => ({ data: { synced: 1 } }) }))
      .rejects.toThrow(/acknowledgement/);
    let active = true;
    const result = await syncWithRetry(['a'], {
      isActive: () => active,
      sessionsOnly: true,
      postSync: async () => { active = false; return { data: { synced: 1 } }; },
    });
    expect(result.cancelled).toBe(true);
    expect(await getPendingCount('a')).toBe(2);
  });

  test('a storage write that does not persist cannot cause an endless batch loop', async () => {
    seedSessions(251);
    AsyncStorage.setItem.mockResolvedValueOnce(undefined);
    const postSync = jest.fn().mockResolvedValue({ data: { synced: 250, syncedAttempts: 250 } });
    await expect(syncChildSessions('a', { postSync })).rejects.toThrow(/local sync queue/);
    expect(postSync).toHaveBeenCalledTimes(1);
    expect(await getPendingCount('a')).toBe(502);
  });

  test('a failed baseline does not requeue an already confirmed goal change', async () => {
    put('goals/a', []);
    put('baseline/a/completed', { childId: 'a', baselineId: 'b1', completedAt: 1 });
    const api = {
      getChildConsent: async () => ({ data: {} }),
      saveChildGoals: jest.fn(async () => ({ data: { goals: [] } })),
      saveChildBaseline: async () => ({ data: {} }),
    };
    await expect(syncChildOnboarding('a', { api })).rejects.toThrow(/Baseline/);
    expect(await getPendingCount('a')).toBe(1);
    put('goals/a', [{ broken: true }]);
    await expect(syncChildOnboarding('a', { api })).rejects.toThrow(/Invalid saved goals/);
    expect(api.saveChildGoals).toHaveBeenCalledTimes(1);
  });

  test.each([[408, 4], [429, 4], [503, 4], [403, 1], [400, 1]])('bounds retries for HTTP %i', async (status, calls) => {
    seedSessions(1);
    const sleep = jest.fn();
    const postSync = jest.fn().mockRejectedValue({ response: { status } });
    const result = await syncWithRetry(['a'], { sessionsOnly: true, sleep, postSync });
    expect(result.failed).toBe(true);
    expect(postSync).toHaveBeenCalledTimes(calls);
    expect(sleep.mock.calls.flat()).toEqual(calls === 1 ? [] : [1000, 2000, 4000]);
    expect(await getPendingCount('a')).toBe(2);
  });

  test('restoring goals never overwrites edits made while waiting for the server', async () => {
    const api = {
      getChildConsent: async () => ({ data: {} }),
      getChildGoals: async () => {
        put('goals/a', []);
        return { data: { goals: [{ id: 'old', type: 'weekly_words', target: 10 }] } };
      },
      getChildBaselines: async () => ({ data: {} }),
    };
    await syncChildOnboarding('a', { api });
    expect(storage['@silent_screen/goals/a']).toBe('[]');
    expect(await getPendingCount('a')).toBe(1);
  });
});

describe('Scheduling for one signed-in guardian', () => {
  test('offline saves stay local and reconnect replays each child once', async () => {
    const sync = jest.fn(async () => ({ synced: 1 }));
    const publish = jest.fn();
    const scheduler = createSyncScheduler(publish, sync);
    scheduler.network({ isConnected: true, isInternetReachable: false });
    scheduler.updateChildren(['a', 'a', 'b']);
    await expect(scheduler.run('a', true)).resolves.toEqual({ offline: true });
    expect(sync).not.toHaveBeenCalled();
    expect(publish).toHaveBeenCalledWith('a', { phase: 'offline' });
    scheduler.network({ isConnected: true, isInternetReachable: true });
    scheduler.network({ isConnected: true, isInternetReachable: true });
    await scheduler.run('b');
    expect(sync.mock.calls.map(([ids]) => ids)).toEqual([['a'], ['b']]);
    expect(publish).toHaveBeenCalledWith('b', { phase: 'done' });
  });

  test('manual taps join a job, new saves get one follow-up and a sibling starts immediately', async () => {
    let finish;
    const sync = jest.fn(async () => ({ synced: 0 }))
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const scheduler = createSyncScheduler(jest.fn(), sync);
    scheduler.updateChildren(['a', 'b']);
    const manual = scheduler.run('a');
    expect(scheduler.run('a')).toBe(manual);
    expect(scheduler.run('a', true)).toBe(manual);
    scheduler.run('a', true);
    await scheduler.run('b');
    expect(sync.mock.calls.map(([ids]) => ids)).toEqual([['a'], ['b']]);
    finish({ synced: 2 });
    await manual;
    expect(sync.mock.calls.map(([ids]) => ids)).toEqual([['a'], ['b'], ['a']]);
  });

  test('logout cancels pending retries and ignores late changes', async () => {
    const publish = jest.fn();
    let finish;
    const sync = jest.fn(() => new Promise((resolve) => { finish = resolve; }));
    const scheduler = createSyncScheduler(publish, sync);
    scheduler.updateChildren(['a']);
    const job = scheduler.run('a', true);
    scheduler.stop();
    expect(sync.mock.calls[0][1].isActive()).toBe(false);
    finish({ synced: 1 });
    await job;
    expect(publish.mock.calls).toEqual([['a', { phase: 'syncing' }]]);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  test('a brief disconnection during upload queues one follow-up and clears the offline message', async () => {
    let finish;
    const sync = jest.fn(async () => ({ synced: 1 }))
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const publish = jest.fn();
    const scheduler = createSyncScheduler(publish, sync);
    scheduler.updateChildren(['a']);
    const first = scheduler.run('a');
    scheduler.network({ isConnected: false });
    expect(publish).toHaveBeenLastCalledWith('a', { phase: 'offline' });
    scheduler.network({ isConnected: true });
    expect(publish).toHaveBeenLastCalledWith('a', { phase: 'syncing' });
    finish({ cancelled: true });
    await first;
    expect(sync).toHaveBeenCalledTimes(2);
    expect(publish).toHaveBeenLastCalledWith('a', { phase: 'done' });
  });
});
