import { api } from '../src/api/client';
import { syncData } from '../src/api/sync';
import { syncGoals } from '../src/modules/m08_sync/preferenceSync';
import { syncPhase } from '../src/modules/m08_sync/syncResult';
import { createSyncScheduler } from '../src/modules/m08_sync/syncScheduler';

afterEach(() => jest.restoreAllMocks());

test('zero inserts on replay still require a receipt for the full batch and correct child', async () => {
  const receipt = { childId: 'a', count: 2 };
  const payload = { sessions: [{ childId: 'a' }], attempts: [{ sessionClientId: 's' }] };
  const post = jest.spyOn(api, 'post');
  for (const invalid of [undefined, { ...receipt, count: 1 }, { ...receipt, childId: 'b' }]) {
    post.mockResolvedValueOnce({ data: { synced: 0, receipt: invalid } });
    await expect(syncData(payload)).rejects.toThrow('Missing batch receipt');
  }
  post.mockResolvedValueOnce({ data: { synced: 0, receipt } });
  await expect(syncData(payload)).resolves.toMatchObject({ data: { synced: 0, receipt } });
});

test('when both devices edit the plan the cloud version wins over the saved base', async () => {
  const plan = (target) => [{ type: 'daily_minutes', target, id: 'daily' }];
  const local = plan(8);
  const remote = plan(10);
  const goalsStore = { getGoals: async () => local, saveGoals: jest.fn() };
  const cloud = { getChildGoals: async () => ({ data: { goals: remote } }), saveChildGoals: jest.fn() };
  const onConflict = jest.fn();
  await syncGoals({ childId: 'a', goalsStore, api: cloud, revisions: { goals: 'new' }, onConflict,
    meta: { goalsFingerprint: JSON.stringify(plan(5)), cloud: { goals: 'old' } } });
  expect(goalsStore.saveGoals).toHaveBeenCalledWith('a', remote, { expected: local });
  expect(cloud.saveChildGoals).not.toHaveBeenCalled();
  expect(onConflict).toHaveBeenCalledWith('goals');
});

test('power pause is cleared by the next successful poll and partial uploads stay visible', async () => {
  const publish = jest.fn();
  const sync = jest.fn().mockResolvedValueOnce({ battery: true }).mockResolvedValueOnce({ synced: 1 });
  const scheduler = createSyncScheduler(publish, sync);
  scheduler.updateChildren(['a']);
  await scheduler.run('a');
  expect(publish).toHaveBeenLastCalledWith('a', { phase: 'battery' });
  await scheduler.poll();
  expect(publish).toHaveBeenLastCalledWith('a', { phase: 'done' });
  expect(syncPhase({ failed: true, confirmed: 2 })).toBe('partial');
  scheduler.stop();
});
