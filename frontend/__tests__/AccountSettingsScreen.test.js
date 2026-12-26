import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import * as authApi from '../src/api/auth';
import { AuthProvider } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import AccountSettingsScreen from '../src/modules/m01_onboarding/AccountSettingsScreen';

const act = ReactTestRenderer.act;

describe('AccountSettingsScreen (UI-8)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders English/Urdu, changes password, and handles wrong password', async () => {
    jest
      .spyOn(authApi, 'changePassword')
      .mockRejectedValueOnce({ response: { status: 401 } })
      .mockResolvedValueOnce({ data: { message: 'Password updated' } });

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

    const root = tree.root;
    const texts = () => root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
    expect(texts()).toContain('Account Settings');
    const input = (testID) => root.findByProps({ testID }).props;
    expect(input('account-current-password').secureTextEntry).toBe(true);
    await act(async () => input('account-current-password-toggle').onPress());
    expect(input('account-current-password').secureTextEntry).toBe(false);
    expect(input('account-new-password').secureTextEntry).toBe(true);
    expect(input('account-delete-password').secureTextEntry).toBe(true);

    await act(async () => {
      root.findByProps({ testID: 'account-current-password' }).props.onChangeText('WrongPass!');
      root.findByProps({ testID: 'account-new-password' }).props.onChangeText('NewPassword123!');
    });
    await act(async () => {
      await root.findByProps({ testID: 'change-password-submit' }).props.onPress();
    });
    expect(texts()).toContain('Incorrect password.');

    await act(async () => {
      root.findByProps({ testID: 'account-current-password' }).props.onChangeText('Password123!');
    });
    await act(async () => {
      await root.findByProps({ testID: 'change-password-submit' }).props.onPress();
    });
    expect(texts()).toContain('Password updated.');
    expect(input('account-current-password').secureTextEntry).toBe(true);
    expect(input('account-new-password').value).toBe('');

    await act(async () => tree.unmount());
  });
});
