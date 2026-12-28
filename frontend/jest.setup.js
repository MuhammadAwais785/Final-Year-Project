/* eslint-env jest */

// Existing store specs operate on logical values. Vault specs use the actual adapter with an injected cipher.
jest.mock('./src/storage/protectedStorage', () => ({
  __esModule: true, default: require('@react-native-async-storage/async-storage'),
  prepareStorage: jest.fn(async () => {}),
}));

// The RN preset uses a function as currentState. Start screens as a foreground
// app. Lifecycle tests explicitly simulate inactive and background states.
require('react-native').AppState.currentState = 'active';
jest.mock('@react-native-community/netinfo', () => ({
  configure: jest.fn(),
  addEventListener: jest.fn(() => jest.fn()),
  refresh: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
  getAllKeys: jest.fn(async () => []),
  removeMany: jest.fn(async () => {}),
}));

jest.mock('react-native-screens', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    enableScreens: jest.fn(),
    screensEnabled: jest.fn(() => false),
    compatibilityFlags: {
      usesNewAndroidHeaderHeightImplementation: true,
    },
    featureFlags: {
      experiment: {},
    },
    Screen: ({ children, ...props }) => React.createElement(View, props, children),
    ScreenContainer: ({ children, ...props }) => React.createElement(View, props, children),
    ScreenStack: ({ children, ...props }) => React.createElement(View, props, children),
    ScreenStackItem: ({ children, ...props }) => React.createElement(View, props, children),
    ScreenStackHeaderConfig: () => null,
    ScreenStackHeaderSubview: () => null,
    ScreenStackHeaderBackButtonImage: () => null,
    ScreenStackHeaderCenterView: () => null,
    ScreenStackHeaderLeftView: () => null,
    ScreenStackHeaderRightView: () => null,
    ScreenStackHeaderSearchBarView: () => null,
    NativeScreen: View,
    NativeScreenContainer: View,
    FullWindowOverlay: View,
  };
});

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  const insets = { top: 0, left: 0, right: 0, bottom: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  const SafeAreaInsetsContext = React.createContext(insets);
  const SafeAreaFrameContext = React.createContext(frame);
  return {
    SafeAreaProvider: ({ children }) =>
      React.createElement(
        SafeAreaFrameContext.Provider,
        { value: frame },
        React.createElement(SafeAreaInsetsContext.Provider, { value: insets }, children),
      ),
    SafeAreaView: ({ children, ...props }) => React.createElement(View, props, children),
    SafeAreaInsetsContext,
    SafeAreaFrameContext,
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { insets, frame },
  };
});

// No test may touch native speech (FR-5). The library's own mock is used, and the shared Doctor voice
// is replaced by one that settles at once, so screens never wait for a "finished" event.
// Tests of the real service build their own with createDoctorVoice(fakeSpeech).
jest.mock('@mhpdev/react-native-speech', () => require('@mhpdev/react-native-speech/jest'));
jest.mock('./src/modules/m02_avatar/doctorVoice', () => {
  const actual = jest.requireActual('./src/modules/m02_avatar/doctorVoice');
  const fake = { speakLine: async () => {}, speakPrompt: async () => true, stopSpeaking: async () => {} };
  return { ...actual, __esModule: true, default: fake };
});

// No test may play real audio: clips are played through an injected player in the Doctor voice tests.
jest.mock('react-native-audio-api', () => ({
  AudioContext: class {
    destination = {};
    currentTime = 0;
    decodeAudioData = jest.fn(async () => ({}));
    createGain = () => ({
      gain: { value: 1, setValueAtTime: jest.fn(), linearRampToValueAtTime: jest.fn() },
      connect: jest.fn(),
    });
    createBufferSource = () => ({ connect: jest.fn(), start: jest.fn(), stop: jest.fn() });
  },
}));

jest.mock('react-native-blob-util', () => ({
  fs: {
    dirs: { CacheDir: '/mock/cache', DocumentDir: '/mock/docs' },
    exists: jest.fn(async () => true),
    writeFile: jest.fn(async () => 0),
    ls: jest.fn(async () => []),
    unlink: jest.fn(async () => {}),
  },
  open: {
    file: jest.fn(async () => {}),
    chooser: jest.fn(async () => {}),
  },
}));

// No test may use the microphone or the Whisper model (BR-20): games get the mock recogniser.
// whisperEngine tests build their own recogniser from fakes.
jest.mock('./src/modules/m04_speech_ai/appRecognizer', () => ({
  appRecognizer: jest.requireActual('./test-utils/mockRecognizer').createMockRecognizer(),
}));

// The shared microphone stream needs the native module: tests get a silent one or inject their own.
jest.mock('./src/modules/m04_speech_ai/micStream', () => ({
  micStream: { start: jest.fn(async () => {}), stop: jest.fn() },
}));
