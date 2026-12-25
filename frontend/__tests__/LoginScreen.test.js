import React from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { api } from '../src/api/client';
import { AuthProvider } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import LoginScreen from '../src/modules/m01_onboarding/LoginScreen';

const act = ReactTestRenderer.act;

async function renderLogin(props = {}) {
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <AuthProvider>
        <LanguageProvider>
          <LoginScreen {...props} />
        </LanguageProvider>
      </AuthProvider>,
    );
  });
  const root = tree.root;
  const texts = () => root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  return { root, texts, unmount: () => act(async () => tree.unmount()) };
}

describe('LoginScreen (UI-8, DESIGN.md)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders English only by default and switches to Urdu only', async () => {
    const en = await renderLogin({ language: 'en' });
    expect(en.texts()).toContain('Silent Screen');
    expect(en.texts()).not.toContain('سائلنٹ اسکرین');
    await en.unmount();

    const ur = await renderLogin({ language: 'ur' });
    expect(ur.texts()).toContain('سائلنٹ اسکرین');
    expect(ur.texts()).not.toContain('Silent Screen');
    await ur.unmount();
  });

  test('changing language mirrors only the artwork and keeps form values and visibility controls', async () => {
    const { root, texts, unmount } = await renderLogin();
    const props = (testID) => root.findByProps({ testID }).props;
    const press = async (id) => act(async () => { props(id).onPress(); });
    expect(StyleSheet.flatten(props('auth-illustration').style).transform).toBeUndefined();
    expect(props('auth-illustration').accessible).toBe(false);
    expect(props('toggle-password').accessibilityLabel).toBe('Show password');
    await act(async () => { props('auth-email').onChangeText('parent@example.org'); });
    await press('lang-ur');
    expect(texts()).toContain('خوش آمدید');
    expect(StyleSheet.flatten(props('auth-illustration').style).transform).toEqual([{ scaleX: -1 }]);
    expect(props('auth-email').value).toBe('parent@example.org');
    expect(props('auth-password').secureTextEntry).toBe(true);
    await press('toggle-password');
    expect(props('auth-password').secureTextEntry).toBe(false);
    expect(props('toggle-password').accessibilityLabel).toBe('پاس ورڈ چھپائیں');
    await press('toggle-password');
    expect(props('auth-password').secureTextEntry).toBe(true);
    await unmount();
  });

  test('large text stacks above the artwork on a narrow phone', async () => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions', 'get')
      .mockReturnValue(() => ({ width: 320, height: 640, fontScale: 1.6 }));
    try {
      const { root, unmount } = await renderLogin();
      const greeting = StyleSheet.flatten(root.findByProps({ testID: 'auth-greeting' }).props.style);
      expect(greeting.width).toBe('100%');
      expect(greeting.paddingBottom).toBeGreaterThan(160);
      await unmount();
    } finally {
      dimensions.mockRestore();
    }
  });

  test('shows inline validation errors without calling API on invalid login', async () => {
    const postSpy = jest.spyOn(api, 'post');
    const { root, texts, unmount } = await renderLogin();

    await act(async () => {
      root.findByProps({ testID: 'auth-submit' }).props.onPress();
    });

    expect(postSpy).not.toHaveBeenCalled();
    expect(texts()).toContain('Please enter a valid email address.');
    expect(texts()).toContain('Please enter your password.');
    await unmount();
  });

  test('supports Create account mode with name, confirm password, and API error banner', async () => {
    jest.spyOn(api, 'post').mockRejectedValue({ response: { status: 409 } });
    const { root, texts, unmount } = await renderLogin();

    await act(async () => {
      root.findByProps({ testID: 'option-register' }).props.onPress();
    });

    const inputs = root.findAllByType(TextInput);
    expect(inputs).toHaveLength(4);

    await act(async () => {
      root.findByProps({ testID: 'auth-name' }).props.onChangeText('Awais');
      root.findByProps({ testID: 'auth-email' }).props.onChangeText('awais@example.com');
      root.findByProps({ testID: 'auth-password' }).props.onChangeText('Password123!');
      root.findByProps({ testID: 'auth-confirm-password' }).props.onChangeText('Password123!');
    });

    await act(async () => {
      await root.findByProps({ testID: 'auth-submit' }).props.onPress();
    });

    expect(api.post).toHaveBeenCalledWith('/auth/register', {
      name: 'Awais',
      email: 'awais@example.com',
      password: 'Password123!',
      language: 'en',
    });
    expect(texts()).toContain('An account with this email already exists.');
    await unmount();
  });

  test('only signs in after verifying the latest signup code for the displayed email', async () => {
    const email = 'awais@example.com';
    const password = 'Password123!';
    const post = jest.spyOn(api, 'post')
      .mockResolvedValueOnce({ data: { verificationRequired: true, email, registrationId: 'first' } })
      .mockRejectedValueOnce({ response: { status: 400 } })
      .mockResolvedValueOnce({ data: { verificationRequired: true, email, registrationId: 'second' } })
      .mockResolvedValueOnce({ data: { verified: true } })
      .mockResolvedValueOnce({ data: { token: 'session', guardian: { id: 'one', email } } });
    jest.spyOn(api, 'get').mockResolvedValue({ data: [] });
    const { root, texts, unmount } = await renderLogin();
    const field = (testID) => root.findByProps({ testID }).props;
    const press = (testID) => act(async () => { await field(testID).onPress(); });
    const enterCode = (code) => act(async () => { field('auth-verification-code').onChangeText(code); });

    await press('option-register');
    await act(async () => {
      field('auth-name').onChangeText('Awais');
      field('auth-email').onChangeText(' AWAIS@example.com ');
      field('auth-password').onChangeText(password);
      field('auth-confirm-password').onChangeText(password);
    });
    await press('auth-submit');
    expect(field('auth-email').value).toBe(email);
    expect(field('auth-email').editable).toBe(false);
    await enterCode('111111');
    await press('auth-submit');
    expect(post).toHaveBeenLastCalledWith('/auth/verify-email', { email, registrationId: 'first', code: '111111' });
    expect(texts()).toContain('This code is incorrect or expired. Try the latest code or request a new one.');
    expect(post).toHaveBeenCalledTimes(2);

    await press('resend-verification-code');
    expect(field('auth-verification-code').value).toBe('');
    await enterCode('222222');
    await press('auth-submit');
    expect(post).toHaveBeenNthCalledWith(4, '/auth/verify-email', { email, registrationId: 'second', code: '222222' });
    expect(post).toHaveBeenLastCalledWith('/auth/login', { email, password });
    await unmount();
  });

  test('the header chevron returns from registration and password recovery to sign in', async () => {
    const { root, unmount } = await renderLogin({ language: 'ur' });
    const press = async (testID) => act(async () => { root.findByProps({ testID }).props.onPress(); });
    for (const entry of ['option-register', 'forgot-password-link']) {
      expect(root.findAllByProps({ testID: 'auth-back' })).toHaveLength(0);
      await press(entry);
      expect(root.findByProps({ accessibilityLabel: 'واپس' }).props.accessibilityRole).toBe('button');
      await press('auth-back');
      expect(root.findByProps({ testID: 'forgot-password-link' })).toBeTruthy();
    }
    await unmount();
  });

  test('supports Forgot password request and confirmation flow in English', async () => {
    const postSpy = jest.spyOn(api, 'post').mockResolvedValue({ data: { message: 'ok' } });
    const { root, texts, unmount } = await renderLogin();

    await act(async () => {
      root.findByProps({ testID: 'forgot-password-link' }).props.onPress();
    });
    expect(texts()).toContain('Reset your password');

    await act(async () => {
      root.findByProps({ testID: 'auth-email' }).props.onChangeText('awais@example.com');
    });
    await act(async () => {
      await root.findByProps({ testID: 'auth-submit' }).props.onPress();
    });
    expect(postSpy).toHaveBeenCalledWith('/auth/forgot-password', { email: 'awais@example.com' });
    expect(texts()).toContain('If an account matches that email, a reset code has been sent.');

    await act(async () => {
      root.findByProps({ testID: 'auth-reset-code' }).props.onChangeText('123456');
      root.findByProps({ testID: 'auth-password' }).props.onChangeText('NewPassword123!');
    });
    await act(async () => {
      await root.findByProps({ testID: 'auth-submit' }).props.onPress();
    });
    expect(postSpy).toHaveBeenCalledWith('/auth/reset-password', {
      email: 'awais@example.com',
      code: '123456',
      newPassword: 'NewPassword123!',
    });
    expect(texts()).toContain('Password updated. You can now sign in with your new password.');
    await unmount();
  });

  test('clears sensitive fields and name when switching modes while preserving email convenience', async () => {
    const { root, unmount } = await renderLogin();

    await act(async () => {
      root.findByProps({ testID: 'option-register' }).props.onPress();
    });
    await act(async () => {
      root.findByProps({ testID: 'auth-name' }).props.onChangeText('Awais');
      root.findByProps({ testID: 'auth-email' }).props.onChangeText('awais@example.com');
      root.findByProps({ testID: 'auth-password' }).props.onChangeText('Password123!');
      root.findByProps({ testID: 'auth-confirm-password' }).props.onChangeText('Password123!');
      root.findByProps({ testID: 'toggle-password' }).props.onPress();
    });

    await act(async () => {
      root.findByProps({ testID: 'option-login' }).props.onPress();
    });
    expect(root.findByProps({ testID: 'auth-email' }).props.value).toBe('awais@example.com');
    expect(root.findByProps({ testID: 'auth-password' }).props.value).toBe('');
    expect(root.findByProps({ testID: 'auth-password' }).props.secureTextEntry).toBe(true);

    await act(async () => {
      root.findByProps({ testID: 'option-register' }).props.onPress();
    });
    expect(root.findByProps({ testID: 'auth-name' }).props.value).toBe('');
    expect(root.findByProps({ testID: 'auth-confirm-password' }).props.value).toBe('');
    await unmount();
  });
});
