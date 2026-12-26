import AsyncStorage from '@react-native-async-storage/async-storage';
import { compareBaselines, summariseBaseline } from '../src/modules/m01_onboarding/baselineAnalysis';
import { loadCompletedHistory, loadInProgress, loadLastCompleted, saveBaseline } from '../src/modules/m01_onboarding/baselineStore';
import { getPendingCount } from '../src/modules/m08_sync/pendingSync';
import { syncChildOnboarding } from '../src/modules/m08_sync/syncService';

const old = {
  baselineId: 'first', childId: 'a', status: 'complete', checklistVersion: 'v1', completedAt: '2026-09-01T10:00:00Z',
  taskIds: ['apple', 'cat'], responses: [{ taskId: 'apple', result: 'said' }, { taskId: 'cat', result: 'inconclusive' }],
};
const recent = { ...old, baselineId: 'second', completedAt: '2026-10-01T10:00:00Z',
  responses: old.responses.map((r) => ({ ...r, result: 'said' })) };
const api = {
  getChildConsent: async () => ({ data: {} }),
  getChildGoals: async () => ({ data: {} }),
  saveChildBaseline: jest.fn(async (id, baseline) => ({ data: { baseline } })),
  getChildBaselines: jest.fn(async () => ({ data: { latestCompleted: recent, baselines: [recent, old, recent] } })),
};

let storage;
beforeEach(() => {
  jest.clearAllMocks();
  storage = {};
  AsyncStorage.getItem.mockImplementation(async (key) => storage[key] ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => { storage[key] = value; });
  AsyncStorage.removeItem.mockImplementation(async (key) => { delete storage[key]; });
});

test('keeps a legacy result, de-duplicates retries, orders by completion and isolates children', async () => {
  storage['@silent_screen/baseline/a/completed'] = JSON.stringify(old);
  await Promise.all([saveBaseline(recent), saveBaseline(recent), saveBaseline(old)]);
  expect(await loadCompletedHistory('a')).toEqual([recent, old]);
  expect(await loadLastCompleted('a')).toEqual(recent);
  expect(await loadCompletedHistory('b')).toEqual([]);
});

test('compares like checklists, keeps zero distinct from skipped and explains different attempts', () => {
  const zero = { ...recent, responses: recent.responses.map((r) => ({ ...r, result: 'inconclusive' })) };
  const skipped = { ...recent, responses: recent.responses.map((r) => ({ ...r, result: 'skipped' })) };
  expect(compareBaselines([recent, old]).change).toBe(50);
  expect(compareBaselines([zero, old]).change).toBe(-50);
  expect(compareBaselines([zero, zero]).change).toBe(0);
  expect(compareBaselines([skipped, old])).toMatchObject({ change: null, reason: 'unscored' });
  expect(compareBaselines([{ ...recent, checklistVersion: 'v2' }, old]).reason).toBe('changed');
  expect(compareBaselines([{ ...recent, taskIds: ['apple'] }, old]).reason).toBe('changed');
  const partial = { ...recent, responses: [recent.responses[0], skipped.responses[1]] };
  expect(compareBaselines([partial, old]).differentAttempts).toBe(true);
  expect(summariseBaseline(partial)).toMatchObject({ score: 100, attempted: 1, named: 1, skipped: 1 });
  expect(summariseBaseline(old).areas).toContainEqual({ skill: 'naming_animals', attempted: 1, named: 0 });
});

test('restores all remote completions without uploading them back or clearing an active draft', async () => {
  const draft = { ...recent, baselineId: 'draft', status: 'incomplete', startedAt: '2026-11-01T10:00:00Z', completedAt: null };
  await saveBaseline(draft);
  await syncChildOnboarding('a', { api });
  expect(await loadCompletedHistory('a')).toEqual([recent, old]);
  expect(await loadInProgress('a')).toEqual(draft);
  expect(await getPendingCount('a')).toBe(0);
  await syncChildOnboarding('a', { api });
  expect(api.saveChildBaseline).toHaveBeenCalledTimes(1);
  expect(api.saveChildBaseline).toHaveBeenCalledWith('a', draft);
});

test('an existing phone receives the missing older result when its latest was already confirmed', async () => {
  storage['@silent_screen/baseline/a/completed'] = JSON.stringify(recent);
  storage['@silent_screen/onboarding_sync_meta/a'] = JSON.stringify({
    completedBaselineFingerprint: `${recent.baselineId}:${recent.completedAt}`,
  });
  await syncChildOnboarding('a', { api });
  expect(await loadCompletedHistory('a')).toEqual([recent, old]);
  expect(api.saveChildBaseline).not.toHaveBeenCalled();
});

test('a partial upload retries only the missing completion in chronological order', async () => {
  await saveBaseline(old);
  await saveBaseline(recent);
  expect(await getPendingCount('a')).toBe(2);
  api.saveChildBaseline.mockResolvedValueOnce({ data: { baseline: old } }).mockRejectedValueOnce(new Error('offline'));
  await expect(syncChildOnboarding('a', { api })).rejects.toThrow('offline');
  expect(await getPendingCount('a')).toBe(1);
  await syncChildOnboarding('a', { api });
  expect(api.saveChildBaseline.mock.calls.map(([, b]) => b.baselineId)).toEqual(['first', 'second', 'second']);
  expect(await getPendingCount('a')).toBe(0);
});

test('rejects another child’s records and ignores a stale download after a local save', async () => {
  api.getChildBaselines.mockResolvedValueOnce({ data: { baselines: [{ ...recent, childId: 'b' }] } });
  await expect(syncChildOnboarding('a', { api })).rejects.toThrow('Baseline child mismatch');
  expect(await loadCompletedHistory('a')).toEqual([]);
  api.getChildBaselines.mockImplementationOnce(async () => {
    await saveBaseline(recent);
    return { data: { baselines: [old] } };
  });
  await syncChildOnboarding('a', { api });
  expect(await loadCompletedHistory('a')).toEqual([recent]);
  expect(await getPendingCount('a')).toBe(1);
});
