import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import * as interventions from '../src/api/interventions';
import * as syncApi from '../src/api/sync';
import { useChildProfile } from '../src/context/ChildProfileContext';
import ParentPortalScreen from '../src/modules/m01_onboarding/ParentPortalScreen';
import * as syncService from '../src/modules/m08_sync/syncService';
import useOfflineSync from '../src/modules/m08_sync/useOfflineSync';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({ guardian: { id: 'guardian' }, profiles: [] }),
}));
jest.mock('../src/context/ChildProfileContext', () => ({ useChildProfile: jest.fn() }));

const status = (childId, sessions) => ({
  data: { childId, counts: { sessions }, lastSyncedAt: '2026-12-03T12:00:00Z' },
});
const select = (id) => useChildProfile.mockReturnValue({ child: { _id: id } });
const ids = ['a'];
function ConnectedPortal({ guardianId }) {
  const { syncChild, statuses } = useOfflineSync(guardianId, ids);
  return <ParentPortalScreen onSyncNow={syncChild} syncStatus={statuses.a} />;
}

let tree;
let pending;
const button = () => tree.root.findByProps({ testID: 'portal-sync-now' }).props;
const texts = () => tree.root.findAllByType(Text).map((item) => item.props.children);

beforeEach(() => {
  jest.clearAllMocks();
  select('a');
  pending = true;
  AsyncStorage.getItem.mockImplementation(async (key) =>
    pending && key === '@silent_screen/sessions/a' ? JSON.stringify({
      sessions: [{ childId: 'a', clientId: 's' }],
      attempts: [{ sessionClientId: 's' }, { sessionClientId: 's' }],
    }) : null);
  jest.spyOn(interventions, 'listInterventions').mockResolvedValue({ data: { activeAlerts: [] } });
  jest.spyOn(syncApi, 'getSyncStatus').mockImplementation(async (id) => status(id, 4));
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.restoreAllMocks();
});

test('an old cloud total never hides pending records and Sync Now waits for completion', async () => {
  let finish;
  const run = jest.fn(() => new Promise((resolve) => { finish = resolve; }));
  await act(async () => { tree = ReactTestRenderer.create(<ParentPortalScreen onSyncNow={run} />); });
  expect(texts()).toContain('3 records waiting to sync');
  expect(texts()).not.toContain('All up to date');
  let finished;
  await act(async () => {
    finished = button().onPress();
    button().onPress();
  });
  expect(run).toHaveBeenCalledWith('a');
  expect(run).toHaveBeenCalledTimes(1);
  expect(button().disabled).toBe(true);
  expect(texts()).toContain('Syncing your data…');
  expect(syncApi.getSyncStatus).toHaveBeenCalledTimes(1);
  await act(async () => {
    pending = false;
    finish({ synced: 1 });
    await finished;
  });
  expect(texts()).toContain('All up to date');
  expect(texts()).not.toContain('3 records waiting to sync');
  expect(syncApi.getSyncStatus).toHaveBeenCalledTimes(2);
  expect(button().disabled).toBe(false);
});

test('offline in Urdu reads the local queue without making requests', async () => {
  await act(async () => {
    tree = ReactTestRenderer.create(<ParentPortalScreen language="ur" syncStatus={{ phase: 'offline' }} />);
  });
  expect(texts()).toContain('3 ریکارڈ سنک ہونا باقی ہیں۔');
  expect(texts()).toContainEqual(expect.stringContaining('ڈیٹا اس فون پر محفوظ ہے'));
  expect(button().disabled).toBe(true);
  expect(syncApi.getSyncStatus).not.toHaveBeenCalled();
  expect(interventions.listInterventions).not.toHaveBeenCalled();
});

test('failed manual sync preserves the count and offers a working retry', async () => {
  const run = jest.fn().mockResolvedValueOnce({ synced: 0, failed: true }).mockResolvedValueOnce({ synced: 1 });
  await act(async () => { tree = ReactTestRenderer.create(<ParentPortalScreen onSyncNow={run} />); });
  await act(async () => { await button().onPress(); });
  expect(texts()).toContain('Sync failed. Try again.');
  expect(texts()).toContain('3 records waiting to sync');
  expect(button().title).toBe('Try Again');
  pending = false;
  await act(async () => { await button().onPress(); });
  expect(texts()).toContain('All up to date');
});

test('a storage read failure or a wrong child in the status response cannot confirm success', async () => {
  const read = AsyncStorage.getItem.getMockImplementation();
  AsyncStorage.getItem.mockImplementation(async (key) => {
    if (key === '@silent_screen/sessions/a') throw new Error('storage error');
    return read(key);
  });
  await act(async () => { tree = ReactTestRenderer.create(<ParentPortalScreen />); });
  expect(texts()).toContain('Could not check sync status. Try again.');
  AsyncStorage.getItem.mockImplementation(read);
  pending = false;
  syncApi.getSyncStatus.mockResolvedValueOnce(status('b', 30));
  await act(async () => { tree.update(<ParentPortalScreen syncStatus={{ phase: 'done' }} />); });
  expect(texts()).toContain('Could not check sync status. Try again.');
  expect(texts()).not.toContain('All up to date');
});

test('changing children discards late alerts and cloud counts for the previous profile', async () => {
  let finishAlerts;
  let finishStatus;
  interventions.listInterventions.mockImplementationOnce(() => new Promise((resolve) => { finishAlerts = resolve; }));
  syncApi.getSyncStatus.mockImplementationOnce(() => new Promise((resolve) => { finishStatus = resolve; }));
  await act(async () => { tree = ReactTestRenderer.create(<ParentPortalScreen />); });
  select('b');
  await act(async () => { tree.update(<ParentPortalScreen />); });
  await act(async () => {
    finishAlerts({ data: { activeAlerts: [{ id: 'old', childId: 'a', message: { en: 'Old alert' } }] } });
    finishStatus(status('a', 9));
  });
  expect(texts()).toContain('4 sessions backed up');
  expect(texts()).not.toContain('9 sessions backed up');
  expect(texts()).not.toContain('Old alert');
  expect(texts()).not.toContain('3 records waiting to sync');
});

test('a connectivity change resumes the signed-in child and logout removes the listener', async () => {
  let listener;
  const remove = jest.fn();
  NetInfo.addEventListener.mockImplementationOnce((fn) => {
    listener = fn;
    listener({ isConnected: false });
    return remove;
  });
  const sync = jest.spyOn(syncService, 'syncWithRetry').mockImplementation(async () => {
    pending = false;
    return { synced: 1 };
  });
  await act(async () => { tree = ReactTestRenderer.create(<ConnectedPortal guardianId="guardian" />); });
  expect(texts()).toContainEqual(expect.stringContaining('Saved on this device'));
  expect(sync).not.toHaveBeenCalled();
  await act(async () => { listener({ isConnected: true, isInternetReachable: true }); });
  expect(sync).toHaveBeenCalledTimes(1);
  expect(texts()).toContain('All up to date');
  await act(async () => { tree.update(<ConnectedPortal guardianId={null} />); });
  expect(remove).toHaveBeenCalledTimes(1);
  listener({ isConnected: false });
  listener({ isConnected: true });
  expect(sync).toHaveBeenCalledTimes(1);
});
