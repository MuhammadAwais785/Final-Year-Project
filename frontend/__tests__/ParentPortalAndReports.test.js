import React, { useEffect } from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import * as authApi from '../src/api/auth';
import * as interventionsApi from '../src/api/interventions';
import * as profilesApi from '../src/api/profiles';
import * as reportsApi from '../src/api/reports';
import * as syncApi from '../src/api/sync';
import { AuthProvider } from '../src/context/AuthContext';
import { ChildProfileProvider, useChildProfile } from '../src/context/ChildProfileContext';
import { ChildProfileProvider as ScreenProfile } from '../test-utils/childProfile';
import { LanguageProvider } from '../src/context/LanguageContext';
import AccountSettingsScreen from '../src/modules/m01_onboarding/AccountSettingsScreen';
import ParentPortalScreen from '../src/modules/m01_onboarding/ParentPortalScreen';
import * as breakStore from '../src/modules/m07_intervention/breakStore';
import { toSyncPayload } from '../src/modules/m08_sync/syncPayload';
import ReportsScreen from '../src/modules/m10_reports/ReportsScreen';

const act = ReactTestRenderer.act;

function SetChild({ child }) {
  const { setChild } = useChildProfile();
  useEffect(() => setChild(child), [child, setChild]);
  return null;
}

describe('Attached backend integrations (Portal alerts, Break store, Token rotation, PDF Reports)', () => {
  const storage = {};

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(storage).forEach((k) => delete storage[k]);
    AsyncStorage.getItem.mockImplementation(async (k) => (k in storage ? storage[k] : null));
    AsyncStorage.setItem.mockImplementation(async (k, v) => { storage[k] = v; });
    AsyncStorage.removeItem.mockImplementation(async (k) => { delete storage[k]; });
    jest.spyOn(profilesApi, 'listProfiles').mockResolvedValue({ data: [] });
  });

  test('breakStore enforces BR-25 field allowlist and persists break events', async () => {
    await expect(
      breakStore.saveBreakEvent('c1', { clientId: 'b-bad', frame: 'secret-img' }),
    ).rejects.toThrow(/BR-25/);

    await breakStore.saveBreakEvent('c1', {
      clientId: 'b-1',
      childId: 'c1',
      activity: 'object_naming',
      triggerType: 'sustained_stress',
      avgStress: 0.71,
      peakStress: 0.88,
      startedAt: 1700000000000,
      endedAt: 1700000040000,
      completed: true,
    });

    const pending = await breakStore.getUnsyncedBreakEvents('c1');
    expect(pending).toHaveLength(1);
    await breakStore.markBreaksSynced('c1', ['b-1']);
    expect(await breakStore.getUnsyncedBreakEvents('c1')).toHaveLength(0);
    expect(await breakStore.getBreakEvents('c1')).toHaveLength(1);
  });

  test('the helper mode switch is per child: off by default, saved when turned on, read again for the same child', async () => {
    jest.spyOn(interventionsApi, 'listInterventions').mockResolvedValue({ data: [] });
    jest.spyOn(syncApi, 'getSyncStatus').mockResolvedValue({ data: {} });
    const mount = (child) => act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider><LanguageProvider><ScreenProfile>
          <SetChild child={child} />
          <ParentPortalScreen language="en" onBack={jest.fn()} onNavigate={jest.fn()} />
        </ScreenProfile></LanguageProvider></AuthProvider>,
      );
    });
    let tree;
    const toggle = () => tree.root.findByProps({ testID: 'helper-switch' });
    await mount({ _id: 'c1', name: 'Ali', age: 5, language: 'en' });
    expect(toggle().props.value).toBe(false);
    await act(async () => { toggle().props.onValueChange(true); });
    expect(toggle().props.value).toBe(true);
    expect(storage['@silent_screen/helper/c1']).toBe('true');
    await act(async () => tree.unmount());
    await mount({ _id: 'c2', name: 'Sara', age: 4, language: 'ur' });
    expect(toggle().props.value).toBe(false);
    await act(async () => tree.unmount());
    await mount({ _id: 'c1', name: 'Ali', age: 5, language: 'en' });
    expect(toggle().props.value).toBe(true);
    await act(async () => tree.unmount());
  });

  test('AccountSettingsScreen preserves new rotated token without triggering logout', async () => {
    storage['@silent_screen/auth_session'] = JSON.stringify({
      token: 'old-jwt',
      guardian: { id: 'g-1', name: 'Awais', email: 'awais@example.com', language: 'en', hasPin: false },
    });
    jest.spyOn(authApi, 'getMe').mockResolvedValue({
      data: { guardian: { id: 'g-1', name: 'Awais', email: 'awais@example.com', language: 'en', hasPin: false } },
    });
    jest.spyOn(authApi, 'changePassword').mockResolvedValue({
      data: { message: 'Password updated', token: 'rotated-jwt' },
    });
    const logoutSpy = jest.spyOn(authApi, 'logout').mockResolvedValue({ data: { loggedOut: true } });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <LanguageProvider>
            <AccountSettingsScreen language="en" onBack={jest.fn()} />
          </LanguageProvider>
        </AuthProvider>,
      );
    });

    await act(async () => {
      tree.root.findByProps({ testID: 'account-current-password' }).props.onChangeText('Password123!');
      tree.root.findByProps({ testID: 'account-new-password' }).props.onChangeText('NewPassword123!');
    });
    await act(async () => {
      await tree.root.findByProps({ testID: 'change-password-submit' }).props.onPress();
    });

    const updatedSession = JSON.parse(storage['@silent_screen/auth_session']);
    expect(updatedSession.token).toBe('rotated-jwt');

    await act(async () => tree.unmount());
    expect(logoutSpy).not.toHaveBeenCalled();
  });

  test('ParentPortalScreen displays gentle alerts, dismisses them, and invokes remote logout', async () => {
    storage['@silent_screen/auth_session'] = JSON.stringify({
      token: 'jwt-1',
      guardian: { id: 'g-1', name: 'Awais', email: 'awais@example.com', language: 'en', hasPin: true },
    });
    jest.spyOn(authApi, 'getMe').mockResolvedValue({
      data: { guardian: { id: 'g-1', name: 'Awais', email: 'awais@example.com', language: 'en', hasPin: true } },
    });
    const logoutSpy = jest.spyOn(authApi, 'logout').mockResolvedValue({ data: { loggedOut: true } });
    jest.spyOn(interventionsApi, 'listInterventions').mockResolvedValue({
      data: {
        breakEvents: [{
          id: 'brk-uuid-1',
          clientId: 'break-1',
          childId: 'c1',
          triggerType: 'sustained_stress', activity: 'object_naming', recovery: 'persistent',
          startedAt: 1700000000000, endedAt: 1700000040000, avgStress: 0.72, peakStress: 0.85,
        }],
      },
    });
    profilesApi.listProfiles.mockResolvedValue({ data: [{ _id: 'c1', name: 'Ali', age: 5, language: 'en' }] });
    jest.spyOn(syncApi, 'getSyncStatus').mockResolvedValue({
      data: { lastSyncedAt: '2026-12-04T05:00:00.000Z', counts: { sessions: 4 } },
    });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <LanguageProvider>
            <ChildProfileProvider>
              <SetChild child={{ _id: 'c1', name: 'Ali', age: 5, language: 'en' }} />
              <ParentPortalScreen language="en" onBack={jest.fn()} onNavigate={jest.fn()} />
            </ChildProfileProvider>
          </LanguageProvider>
        </AuthProvider>,
      );
    });

    const texts = () => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(texts()).toContain('Please check in gently with your child.');
    expect(texts()).toContain('4 sessions backed up');

    await act(async () => {
      await tree.root.findByProps({ testID: 'dismiss-alert-brk-uuid-1' }).props.onPress();
    });
    const waiting = await breakStore.getUnsyncedBreakEvents('c1');
    expect(waiting).toMatchObject([
      { clientId: 'break-1', acknowledgedAt: expect.any(Number) },
    ]);
    expect(toSyncPayload({ breakEvents: waiting }).breakEvents).toEqual([
      { clientId: 'break-1', childId: 'c1', acknowledged: true },
    ]);
    expect(texts()).not.toContain('Please check in gently with your child.');

    await act(async () => {
      tree.root.findByProps({ testID: 'nav-logout' }).props.onPress();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);

    await act(async () => tree.unmount());
  });

  test('offline reports show local progress and keep PDF disabled without fetching', async () => {
    const fetch = jest.spyOn(reportsApi, 'fetchReports');
    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <LanguageProvider>
          <ScreenProfile>
            <ReportsScreen childId="c1" language="ur" offline />
          </ScreenProfile>
        </LanguageProvider>,
      );
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(tree.root.findByProps({ testID: 'export-pdf' }).props.disabled).toBe(true);
    expect(tree.root.findByProps({ testID: 'share-report' }).props.disabled).toBe(false);
    await act(async () => tree.root.findByProps({ testID: 'option-30d' }).props.onPress());
    expect(tree.root.findAllByType(Text).some((node) => node.props.children === 'پچھلے 30 دنوں کا خلاصہ')).toBe(true);
    await act(async () => tree.unmount());
  });

  test('ReportsScreen loads merged data, switches period, and exports server PDF', async () => {
    jest.spyOn(reportsApi, 'fetchReports').mockResolvedValue({
      data: {
        sessions: [{
          clientId: 'remote-s1',
          childId: 'c1',
          activity: 'object_naming',
          startedAt: Date.now() - 120000,
          endedAt: Date.now(),
          stars: 6,
          practiced: 3,
          correct: 3,
          partial: false,
        }],
        attempts: ['apple', 'ball', 'cat'].map((promptId, i) => ({
          sessionClientId: 'remote-s1', promptId, status: 'recognized', score: 90, at: Date.now() - 3000 + i,
        })),
      },
    });
    const exportSpy = jest.spyOn(reportsApi, 'exportReport').mockResolvedValue({
      data: new ArrayBuffer(2048),
    });

    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <LanguageProvider>
          <ScreenProfile>
            <SetChild child={{ _id: 'c1', name: 'Ali', age: 5, language: 'en' }} />
            <ReportsScreen language="en" onBack={jest.fn()} />
          </ScreenProfile>
        </LanguageProvider>,
      );
    });

    const texts = () => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(texts()).toContain('3/3 (100%)');
    await act(async () => tree.root.findByProps({ testID: 'metric-minutes' }).props.onPress());

    await act(async () => {
      tree.root.findByProps({ testID: 'option-14d' }).props.onPress();
    });
    expect(texts()).toContain('Last 14 Days Summary');
    expect(tree.root.findByProps({ testID: 'metric-minutes' }).props.accessibilityState.selected).toBe(true);
    expect(reportsApi.fetchReports).toHaveBeenCalledTimes(1);

    await act(async () => {
      await tree.root.findByProps({ testID: 'export-pdf' }).props.onPress();
    });
    expect(exportSpy).toHaveBeenCalledWith('c1', expect.objectContaining({
      period: '14d',
      format: 'pdf',
      lang: 'en',
    }));
    expect(texts()).toContain('PDF report ready from server (2 KB).');

    await act(async () => tree.unmount());
  });
});
