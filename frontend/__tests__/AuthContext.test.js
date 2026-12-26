import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import { api, setAuthToken } from '../src/api/client';
import { changePassword, deleteMe, saveAccountPin, verifyAccountPin } from '../src/api/auth';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { AUTH_PROFILES_KEY, AUTH_SESSION_KEY } from '../src/modules/m01_onboarding/authStore';

const act = ReactTestRenderer.act;

function Probe() {
  const { guardian, profiles, initializing } = useAuth();
  return (
    <Text testID="probe">
      {JSON.stringify({ initializing, guardian: guardian?.email || null, profiles: profiles.length })}
    </Text>
  );
}

describe('AuthContext session persistence', () => {
  const originalAdapter = api.defaults.adapter;
  let tree;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await act(async () => tree?.unmount());
    tree = null;
    api.defaults.adapter = originalAdapter;
    setAuthToken(null);
    jest.restoreAllMocks();
  });

  test('restores saved session offline when network refresh fails', async () => {
    AsyncStorage.getItem.mockImplementation(async (key) => {
      if (key === AUTH_SESSION_KEY) {
        return JSON.stringify({
          token: 'saved-jwt',
          guardian: { id: 'g-1', name: 'Awais', email: 'awais@example.com', language: 'en' },
        });
      }
      if (key === AUTH_PROFILES_KEY) {
        return JSON.stringify([{ _id: 'c-1', name: 'Ali', age: 5, language: 'en' }]);
      }
      return null;
    });
    jest.spyOn(api, 'get').mockRejectedValue(new Error('Network Error'));

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
    });

    const state = JSON.parse(tree.root.findByProps({ testID: 'probe' }).props.children);
    expect(state).toEqual({
      initializing: false,
      guardian: 'awais@example.com',
      profiles: 1,
    });
  });

  test('clears stored session when background /auth/me returns 401', async () => {
    AsyncStorage.getItem.mockImplementation(async (key) => {
      if (key === AUTH_SESSION_KEY) {
        return JSON.stringify({
          token: 'expired-jwt',
          guardian: { id: 'g-1', name: 'Awais', email: 'awais@example.com', language: 'en' },
        });
      }
      return null;
    });

    api.defaults.adapter = jest.fn((config) => Promise.reject({
      config, response: { status: 401, data: { message: 'Invalid or expired token' } },
    }));

    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <Probe />
        </AuthProvider>,
      );
    });

    expect(api.defaults.adapter).toHaveBeenCalledTimes(1);
    const state = JSON.parse(tree.root.findByProps({ testID: 'probe' }).props.children);
    expect(state.guardian).toBeNull();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(AUTH_SESSION_KEY);
  });

  test('keeps the session for credential retries and only logs out on a current session failure', async () => {
    const guardian = { id: 'g-1', email: 'parent@example.com' };
    AsyncStorage.getItem.mockImplementation(async (key) =>
      key === AUTH_SESSION_KEY ? JSON.stringify({ token: 'original', guardian }) : null);
    let failure = { code: 'INVALID_CREDENTIALS', message: 'Try again' };
    api.defaults.adapter = (config) => {
      if (config.method === 'get') {
        return Promise.resolve({ config, status: 200, data: config.url === '/auth/me' ? { guardian } : [] });
      }
      return Promise.reject({ config, response: { status: 401, data: failure } });
    };
    await act(async () => {
      tree = ReactTestRenderer.create(<AuthProvider><Probe /></AuthProvider>);
    });
    const currentGuardian = () => JSON.parse(tree.root.findByProps({ testID: 'probe' }).props.children).guardian;
    const rejected = (call) => expect(call).rejects.toMatchObject({ response: { status: 401 } });
    await act(async () => {
      await rejected(verifyAccountPin('1111'));
      await rejected(changePassword({ currentPassword: 'wrong', newPassword: 'Password123!' }));
      await rejected(saveAccountPin({ password: 'wrong', pin: '2468' }));
      await rejected(deleteMe('wrong'));
      failure = { message: 'Incorrect PIN' };
      await rejected(verifyAccountPin('1111'));
      failure = { message: 'Current password is incorrect' };
      await rejected(changePassword({ currentPassword: 'wrong', newPassword: 'Password123!' }));
      failure = { message: 'Session is no longer valid' };
      await rejected(api.post('/auth/pin/verify', {}, { headers: { Authorization: 'Bearer older' } }));
    });
    expect(currentGuardian()).toBe(guardian.email);
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
    await act(async () => { await rejected(verifyAccountPin('1111')); });
    expect(currentGuardian()).toBeNull();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(AUTH_SESSION_KEY);
  });
});
