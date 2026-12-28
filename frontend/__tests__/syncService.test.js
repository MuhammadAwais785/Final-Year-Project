import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadConsent, saveConsent } from '../src/modules/m01_onboarding/consentStore';
import {
  syncChildOnboarding,
  syncChildSessions,
  syncWithRetry,
  toSyncPayload,
} from '../src/modules/m08_sync/syncService';

describe('M-08 syncService', () => {
  const storage = {};

  beforeEach(() => {
    Object.keys(storage).forEach((k) => delete storage[k]);
    AsyncStorage.getItem.mockImplementation(async (k) => (k in storage ? storage[k] : null));
    AsyncStorage.setItem.mockImplementation(async (k, v) => { storage[k] = v; });
    AsyncStorage.removeItem.mockImplementation(async (k) => { delete storage[k]; });
  });

  test('play rewards strip local fields and stay pending until a valid acknowledgement', async () => {
    const row = { childId: 'a', clientId: 'touch-1', mode: 'colour_touch', turns: 6, stars: 11, endedAt: 20000 };
    const playRewardStore = {
      pendingPlayRewards: async () => [{ ...row, synced: false, ignored: 'local' }],
      markPlaySynced: jest.fn(),
    };
    const sessionStore = { getUnsynced: async () => ({ sessions: [], attempts: [] }) };
    const postSync = jest.fn(async () => ({ data: { synced: 0 } }));
    const deps = { sessionStore, playRewardStore, postSync, stressStore: null, breakStore: null };
    await expect(syncChildSessions('a', deps)).rejects.toThrow('acknowledgement');
    expect(playRewardStore.markPlaySynced).not.toHaveBeenCalled();
    expect(postSync.mock.calls[0][0].playRewards).toEqual([row]);
    postSync.mockResolvedValueOnce({ data: { synced: 0, syncedPlayRewards: 0 } });
    await syncChildSessions('a', deps);
    expect(playRewardStore.markPlaySynced).toHaveBeenCalledWith('a', ['touch-1']);
  });

  const sampleSession = {
    clientId: 's-1',
    childId: 'child-1',
    activity: 'object_naming',
    startedAt: 1700000000000,
    endedAt: 1700000090000,
    stars: 4,
    practiced: 2,
    correct: 2,
    partial: false,
    synced: false,
  };

  const sampleAttempt = {
    sessionClientId: 's-1',
    promptId: 'apple',
    status: 'recognized',
    score: 90,
    hintLevel: 0,
    at: 1700000030000,
  };

  test('legacy unscorable attempts sync without a score and a real zero survives', () => {
    const payload = toSyncPayload({ attempts: [
      { ...sampleAttempt, status: 'inconclusive', score: 20 },
      { ...sampleAttempt, status: 'no_response', score: 0 },
      { ...sampleAttempt, judgedBy: 'parent' },
      { ...sampleAttempt, status: 'incorrect', score: 0 },
    ] });
    expect(payload.attempts.map((row) => row.score)).toEqual([null, null, null, 0]);
    expect(payload.attempts[2]).not.toHaveProperty('judgedBy');
  });

  test('toSyncPayload drops heard, audio, transcript and any extra keys (BR-20, audit F34)', () => {
    const payload = toSyncPayload({
      sessions: [{ ...sampleSession, transcript: 'x', audio: 'b64', round: { attemptLog: [] } }],
      attempts: [{ ...sampleAttempt, heard: 'apel', audio: 'b64', transcript: 'x', extra: 1 }],
    });
    const text = JSON.stringify(payload);
    ['heard', 'audio', 'transcript', 'extra', 'b64', 'apel', 'round'].forEach((k) => expect(text).not.toContain(k));
  });

  test('toSyncPayload strips local synced flag and keeps BR-20 allowed keys only', () => {
    const payload = toSyncPayload({ sessions: [sampleSession], attempts: [sampleAttempt] });
    expect(payload.sessions[0]).not.toHaveProperty('synced');
    expect(Object.keys(payload.sessions[0]).sort()).toEqual([
      'activity',
      'childId',
      'clientId',
      'correct',
      'endedAt',
      'partial',
      'practiced',
      'stars',
      'startedAt',
    ]);
    expect(Object.keys(payload.attempts[0]).sort()).toEqual([
      'at',
      'hintLevel',
      'promptId',
      'score',
      'sessionClientId',
      'status',
    ]);
  });

  test('skips network call when nothing is unsynced', async () => {
    const sessionStore = {
      getUnsynced: jest.fn(async () => ({ sessions: [], attempts: [] })),
      markSynced: jest.fn(),
    };
    const postSync = jest.fn();

    const result = await syncChildSessions('child-1', { sessionStore, postSync });
    expect(result).toEqual({ synced: 0, skipped: true });
    expect(postSync).not.toHaveBeenCalled();
    expect(sessionStore.markSynced).not.toHaveBeenCalled();
  });

  test('posts unsynced sessions and attempts and marks them synced on success', async () => {
    const sessionStore = {
      getUnsynced: jest.fn(async () => ({ sessions: [sampleSession], attempts: [sampleAttempt] })),
      markSynced: jest.fn(async () => {}),
    };
    const postSync = jest.fn(async () => ({ data: { synced: 1, syncedAttempts: 1 } }));

    const result = await syncChildSessions('child-1', { sessionStore, postSync });
    expect(result).toEqual({ synced: 1, syncedAttempts: 1, syncedStressSummaries: 0, skipped: false });
    expect(postSync).toHaveBeenCalledTimes(1);
    expect(sessionStore.markSynced).toHaveBeenCalledWith('child-1', ['s-1'], undefined);
  });

  test('withdrawing sharing while offline holds back queued mood data but allows ordinary progress', async () => {
    await saveConsent('child-1', { audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });
    await saveConsent('child-1', { audioLocalAllowed: true, cameraAllowed: false });
    const queued = { clientId: 'queued', childId: 'child-1', avgStress: 0.7 };
    const sessionStore = {
      getUnsynced: async () => ({ sessions: [sampleSession], attempts: [sampleAttempt] }),
      markSynced: jest.fn(),
    };
    const stressStore = { getUnsyncedStressSummaries: async () => [queued], markStressSynced: jest.fn() };
    const breakStore = { getUnsyncedBreakEvents: async () => [queued], markBreaksSynced: jest.fn() };
    const postSync = jest.fn(async () => ({ data: { synced: 1, syncedAttempts: 1 } }));
    await syncChildSessions('child-1', { sessionStore, stressStore, breakStore, postSync });
    expect(Object.keys(postSync.mock.calls[0][0]).sort()).toEqual(['attempts', 'sessions']);
    expect(stressStore.markStressSynced).not.toHaveBeenCalled();
    expect(breakStore.markBreaksSynced).not.toHaveBeenCalled();
  });

  test('syncChildSessions includes unsynced derived stress summaries and marks them synced', async () => {
    await saveConsent('child-1', { audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });
    const stressItem = {
      clientId: 'st-1',
      childId: 'child-1',
      activity: 'object_naming',
      avgStress: 0.72,
      peakStress: 0.88,
      sampleCount: 4,
      at: 1700000040000,
      synced: false,
    };
    const sessionStore = {
      getUnsynced: jest.fn(async () => ({ sessions: [], attempts: [] })),
      markSynced: jest.fn(async () => {}),
    };
    const stressStore = {
      getUnsyncedStressSummaries: jest.fn(async () => [stressItem]),
      markStressSynced: jest.fn(async () => {}),
    };
    const postSync = jest.fn(async () => ({
      data: { synced: 0, syncedAttempts: 0, syncedStressSummaries: 1 },
    }));

    const result = await syncChildSessions('child-1', { sessionStore, stressStore, postSync });
    expect(result).toEqual({ synced: 0, syncedAttempts: 0, syncedStressSummaries: 1, skipped: false });
    expect(postSync.mock.calls[0][0].stressSummaries[0]).not.toHaveProperty('synced');
    expect(stressStore.markStressSynced).toHaveBeenCalledWith('child-1', ['st-1']);
  });

  test('retries with exponential backoff on network errors and never deletes unsynced data', async () => {
    const sessionStore = {
      getUnsynced: jest.fn(async () => ({ sessions: [sampleSession], attempts: [] })),
      markSynced: jest.fn(),
    };
    const postSync = jest
      .fn()
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ data: { synced: 1, syncedAttempts: 0 } });
    const sleep = jest.fn(async () => {});

    const result = await syncWithRetry(['child-1'], {
      sessionStore,
      postSync,
      sleep,
      baseDelayMs: 500,
      maxRetries: 3,
      sessionsOnly: true,
    });

    expect(result).toEqual({ synced: 1 });
    expect(sleep).toHaveBeenNthCalledWith(1, 500);
    expect(sleep).toHaveBeenNthCalledWith(2, 1000);
    expect(sessionStore.markSynced).toHaveBeenCalledWith('child-1', ['s-1'], undefined);
  });

  test('concurrent sync requests for different children both read their queues', async () => {
    const sessionStore = {
      getUnsynced: jest.fn(async () => ({ sessions: [], attempts: [] })),
      markSynced: jest.fn(),
    };
    const deps = { sessionStore, sessionsOnly: true };
    const first = syncWithRetry(['c1'], deps);
    const next = syncWithRetry(['c2'], deps);
    await Promise.all([first, next]);
    expect(sessionStore.getUnsynced.mock.calls).toEqual([['c1'], ['c2']]);
  });

  test('logs out immediately on 401 without retrying', async () => {
    const sessionStore = {
      getUnsynced: jest.fn(async () => ({ sessions: [sampleSession], attempts: [] })),
      markSynced: jest.fn(),
    };
    const postSync = jest.fn().mockRejectedValue({ response: { status: 401 } });
    const onUnauthorized = jest.fn();
    const sleep = jest.fn();

    const result = await syncWithRetry(['child-1'], {
      sessionStore,
      postSync,
      sleep,
      onUnauthorized,
      sessionsOnly: true,
    });

    expect(result).toEqual({ synced: 0, unauthorized: true });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(sessionStore.markSynced).not.toHaveBeenCalled();
  });

  test('syncChildOnboarding pushes local consent, goals, and baseline without duplicating unchanged syncs', async () => {
    const consent = { childId: 'c1', audioLocalAllowed: true, cameraAllowed: false, derivedSyncAllowed: true, version: 1, updatedAt: '2026-11-28T10:00:00.000Z' };
    const goals = [{ id: 'g1', type: 'weekly_words', target: 10 }];
    const baseline = { baselineId: 'b1', childId: 'c1', checklistVersion: 'v1', taskIds: ['apple'], responses: [], attempts: 1, baselineScore: 100, status: 'complete', startedAt: '2026-11-28T09:00:00.000Z', completedAt: '2026-11-28T09:05:00.000Z' };

    const api = {
      getChildConsent: jest.fn(),
      saveChildConsent: jest.fn(async () => ({ data: { consent } })),
      getChildGoals: jest.fn(),
      saveChildGoals: jest.fn(async () => ({ data: { goals } })),
      getChildBaselines: jest.fn(),
      saveChildBaseline: jest.fn(async () => ({ data: { baseline } })),
    };

    const deps = {
      consentStore: { loadConsent: async () => consent },
      goalsStore: { getGoals: async () => goals, saveGoals: jest.fn() },
      baselineStore: { loadLastCompleted: async () => baseline, loadInProgress: async () => null, saveBaseline: jest.fn() },
      api,
    };

    const first = await syncChildOnboarding('c1', deps);
    expect(first).toEqual({ syncedOnboarding: true });
    expect(api.saveChildConsent).toHaveBeenCalledTimes(1);
    expect(api.saveChildGoals).toHaveBeenCalledTimes(1);
    expect(api.saveChildBaseline).toHaveBeenCalledTimes(1);

    const second = await syncChildOnboarding('c1', deps);
    expect(second).toEqual({ syncedOnboarding: false });
    expect(api.saveChildConsent).toHaveBeenCalledTimes(1);
  });

  test('a simultaneous edit on another phone keeps withdrawals and a newer remote version refreshes the local choice', async () => {
    const local = await saveConsent('kid', { audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: false });
    const remote = { ...local, audioLocalAllowed: false, cameraAllowed: false };
    const api = {
      saveChildConsent: jest.fn(async (id, consent) => ({ data: { consent } }))
        .mockResolvedValueOnce({ data: { consent: remote } }),
      getChildConsent: jest.fn(async () => ({ data: { consent: remote } })),
      getChildGoals: async () => ({ data: { goals: [] } }),
      getChildBaselines: async () => ({ data: {} }),
    };
    await syncChildOnboarding('kid', { api });
    expect(api.saveChildConsent).toHaveBeenCalledTimes(2);
    expect(await loadConsent('kid')).toMatchObject({ version: 2, audioLocalAllowed: false, cameraAllowed: false });
    api.getChildConsent.mockResolvedValueOnce({ data: { consent: { ...remote, version: 3, audioLocalAllowed: true } } });
    await syncChildOnboarding('kid', { api });
    expect(await loadConsent('kid')).toMatchObject({ version: 3, audioLocalAllowed: true, cameraAllowed: false });
    expect(api.saveChildConsent).toHaveBeenCalledTimes(2);
  });

  test('syncChildOnboarding restores remote consent, goals, and baseline when phone storage is empty', async () => {
    const remoteConsent = { childId: 'c2', audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: false, version: 2, updatedAt: '2026-11-28T10:00:00.000Z' };
    const remoteGoals = [{ id: 'g2', type: 'daily_minutes', target: 10 }];
    const remoteBaseline = { baselineId: 'b2', childId: 'c2', checklistVersion: 'v1', taskIds: ['apple'], responses: [], attempts: 1, baselineScore: 80, status: 'complete', startedAt: '2026-11-28T09:00:00.000Z', completedAt: '2026-11-28T09:05:00.000Z' };

    const saveGoals = jest.fn(async () => remoteGoals);
    const saveBaseline = jest.fn(async () => {});
    const restoreRewards = jest.fn(async () => {});
    const progress = { totalStars: 14, todayStars: 2, activities: [{ activity: 'object_naming', starsEarned: 14 }] };

    await syncChildOnboarding('c2', {
      goalsStore: { getGoals: async () => null, saveGoals },
      baselineStore: { loadLastCompleted: async () => null, loadInProgress: async () => null, saveBaseline },
      rewardStore: { getRewards: async () => ({ totalStars: 0 }), restoreRewards },
      api: {
        getChildConsent: async () => ({ data: { consent: remoteConsent } }),
        saveChildConsent: jest.fn(),
        getChildGoals: async () => ({ data: { goals: remoteGoals } }),
        saveChildGoals: jest.fn(),
        getChildBaselines: async () => ({ data: { latestCompleted: remoteBaseline, inProgress: null } }),
        saveChildBaseline: jest.fn(),
        getChildGameProgress: async () => ({ data: progress }),
      },
    });

    expect(JSON.parse(storage['@silent_screen/consent/c2'])).toEqual(remoteConsent);
    expect(saveGoals).toHaveBeenCalledWith('c2', remoteGoals, { expected: null });
    expect(saveBaseline).toHaveBeenCalledWith(remoteBaseline);
    expect(restoreRewards.mock.calls[0].slice(0, 2)).toEqual(['c2', progress]);
  });

  test('syncChildSessions uploads unsynced break events and marks them synced', async () => {
    await saveConsent('child-1', { audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: true });
    const breakItem = {
      clientId: 'brk-1',
      childId: 'child-1',
      activity: 'object_naming',
      triggerType: 'sustained_stress',
      avgStress: 0.72,
      peakStress: 0.85,
      startedAt: 1700000040000,
      endedAt: 1700000080000,
      completed: true,
      synced: false,
    };
    const sessionStore = {
      getUnsynced: jest.fn(async () => ({ sessions: [], attempts: [] })),
      markSynced: jest.fn(async () => {}),
    };
    const breakStore = {
      getUnsyncedBreakEvents: jest.fn(async () => [breakItem]),
      markBreaksSynced: jest.fn(async () => {}),
    };
    const postSync = jest.fn(async () => ({
      data: { synced: 0, syncedAttempts: 0, syncedStressSummaries: 0, syncedBreakEvents: 1 },
    }));

    const result = await syncChildSessions('child-1', { sessionStore, breakStore, postSync });
    expect(result).toEqual({
      synced: 0,
      syncedAttempts: 0,
      syncedStressSummaries: 0,
      syncedBreakEvents: 1,
      skipped: false,
    });
    expect(postSync.mock.calls[0][0].breakEvents[0]).not.toHaveProperty('synced');
    expect(breakStore.markBreaksSynced).toHaveBeenCalledWith('child-1', ['brk-1']);
  });

  test('syncChildOnboarding pushes and restores Doctor avatar customisation', async () => {
    const remoteAvatar = {
      name: null, background: 'none',
      appearance: { outfit: 'green', cap: true, glasses: false, stethoscope: true },
    };
    const saveAvatar = jest.fn(async () => remoteAvatar);
    const saveChildAvatar = jest.fn(async (childId, value) => ({ data: {
      childId, avatar: { ...remoteAvatar, ...value },
    } }));

    const deps = {
      consentStore: { loadConsent: async () => null },
      goalsStore: { getGoals: async () => null, saveGoals: jest.fn() },
      baselineStore: { loadLastCompleted: async () => null, loadInProgress: async () => null, saveBaseline: jest.fn() },
      avatarStore: { loadSavedAvatar: async () => null, saveAvatar },
      rewardStore: { getRewards: async () => ({ totalStars: 0 }), addStars: jest.fn() },
      api: {
        getChildConsent: async () => ({ data: { consent: null } }),
        saveChildConsent: jest.fn(),
        getChildGoals: async () => ({ data: { goals: [] } }),
        saveChildGoals: jest.fn(),
        getChildBaselines: async () => ({ data: {} }),
        saveChildBaseline: jest.fn(),
        getChildAvatar: async (childId) => ({ data: { childId, avatar: remoteAvatar } }),
        saveChildAvatar,
        getChildGameProgress: async () => ({ data: { totalStars: 0 } }),
      },
    };
    await syncChildOnboarding('c3', deps);
    expect(saveAvatar).toHaveBeenCalledWith('c3', remoteAvatar, expect.objectContaining({ expected: null }));
    expect(saveChildAvatar).not.toHaveBeenCalled();

    const legacy = { name: 'Sunny', background: 'mint' };
    deps.avatarStore.loadSavedAvatar = async () => legacy;
    await syncChildOnboarding('c3', deps);
    expect(saveChildAvatar).toHaveBeenCalledWith('c3', legacy);
    const merged = { ...remoteAvatar, ...legacy };
    expect(saveAvatar).toHaveBeenLastCalledWith('c3', merged, expect.objectContaining({ expected: legacy }));
    deps.avatarStore.loadSavedAvatar = async () => merged;
    await syncChildOnboarding('c3', deps);
    expect(saveChildAvatar).toHaveBeenCalledTimes(1);
  });

  test('syncChildOnboarding restores remote game sessions on a fresh device for level badges', async () => {
    const remoteSessions = [
      {
        clientId: 'srv-1',
        childId: 'c4',
        activity: 'sound_imitation',
        level: 1,
        startedAt: 100,
        endedAt: 200,
        stars: 6,
        practiced: 3,
        correct: 3,
        partial: false,
      },
    ];
    const mergeSyncedSessions = jest.fn(async () => 1);
    const attempts = [{ sessionClientId: 'srv-1', promptId: 'aa', status: 'recognized', hintLevel: 0, at: 150 }];
    const getChildGameSessions = jest.fn(async () => ({ data: { sessions: remoteSessions, attempts } }));

    await syncChildOnboarding('c4', {
      consentStore: { loadConsent: async () => null },
      goalsStore: { getGoals: async () => null, saveGoals: jest.fn() },
      baselineStore: { loadLastCompleted: async () => null, loadInProgress: async () => null, saveBaseline: jest.fn() },
      avatarStore: { loadSavedAvatar: async () => null, saveAvatar: jest.fn() },
      rewardStore: { getRewards: async () => ({ totalStars: 0 }), addStars: jest.fn() },
      sessionStore: { getSessions: async () => [], mergeSyncedSessions },
      api: {
        getChildConsent: async () => ({ data: { consent: null } }),
        saveChildConsent: jest.fn(),
        getChildGoals: async () => ({ data: { goals: [] } }),
        saveChildGoals: jest.fn(),
        getChildBaselines: async () => ({ data: {} }),
        saveChildBaseline: jest.fn(),
        getChildAvatar: async () => ({ data: { avatar: { name: null, background: 'none' } } }),
        saveChildAvatar: jest.fn(),
        getChildGameProgress: async () => ({ data: { totalStars: 0 } }),
        getChildGameSessions,
      },
    });

    expect(getChildGameSessions).toHaveBeenCalledWith('c4', { limit: 200, offset: 0, includeAttempts: true });
    expect(mergeSyncedSessions).toHaveBeenCalledWith('c4', remoteSessions, attempts, undefined);
  });

  test('an interrupted history upgrade retries by ID and checkpoints only after the last page', async () => {
    const meta = '@silent_screen/onboarding_sync_meta/c4';
    storage[meta] = JSON.stringify({ trophyHistoryRestored: true });
    const first = { clientId: 'recent', childId: 'c4', activity: 'object_naming', endedAt: 400 };
    const second = { ...first, clientId: 'older', endedAt: 200 };
    const page = (row, hasMore) => ({ data: { sessions: [row], attempts: [], pagination: { hasMore } } });
    const getChildGameSessions = jest.fn()
      .mockResolvedValueOnce(page(first, true))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(page(first, true))
      .mockResolvedValueOnce(page(second, false));
    const deps = {
      consentStore: { loadConsent: async () => null },
      goalsStore: { getGoals: async () => null },
      baselineStore: { loadLastCompleted: async () => null, loadInProgress: async () => null },
      sessionStore: { mergeSyncedSessions: jest.fn() },
      api: {
        getChildConsent: async () => ({ data: { consent: null } }),
        getChildGoals: async () => ({ data: { goals: [] } }),
        getChildGameSessions,
      },
    };
    await expect(syncChildOnboarding('c4', deps)).rejects.toThrow('offline');
    expect(JSON.parse(storage[meta]).progressHistoryVersion).toBeUndefined();
    await syncChildOnboarding('c4', deps);
    await syncChildOnboarding('c4', deps);
    expect(getChildGameSessions.mock.calls.map(([, options]) => options.offset)).toEqual([0, 1, 0, 1]);
    expect(deps.sessionStore.mergeSyncedSessions).toHaveBeenCalledTimes(3);
  });
});
