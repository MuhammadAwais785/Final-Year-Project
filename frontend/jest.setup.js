/* eslint-env jest */
jest.mock('@react-native-community/netinfo', () => ({
  configure: jest.fn(),
  addEventListener: jest.fn(() => jest.fn()),
  refresh: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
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
  const fake = { speakLine: async () => {}, stopSpeaking: async () => {}, hasVoice: async () => false };
  return { ...actual, ...fake, __esModule: true, default: fake };
});

// No test may play real audio: clips are played through an injected player in the Doctor voice tests.
jest.mock('react-native-audio-api', () => ({
  AudioContext: class {
    destination = {};
    decodeAudioData = jest.fn(async () => ({}));
    createGain = () => ({ gain: { value: 1 }, connect: jest.fn() });
    createBufferSource = () => ({ connect: jest.fn(), start: jest.fn(), stop: jest.fn() });
  },
}));

jest.mock('react-native-blob-util', () => ({
  fs: {
    dirs: { CacheDir: '/mock/cache', DocumentDir: '/mock/docs' },
    writeFile: jest.fn(async () => 0),
  },
  open: {
    file: jest.fn(async () => {}),
    chooser: jest.fn(async () => {}),
  },
}));

// No test may use the microphone or the Whisper model (BR-20): games get the mock recogniser.
// whisperEngine tests build their own recogniser from fakes.
jest.mock('./src/modules/m04_speech_ai/appRecognizer', () => ({
  appRecognizer: jest.requireActual('./src/modules/m04_speech_ai/mockRecognizer').speechRecognizer,
}));

// The shared microphone stream needs the native module: tests get a silent one or inject their own.
jest.mock('./src/modules/m04_speech_ai/micStream', () => ({
  micStream: { start: jest.fn(async () => {}), stop: jest.fn() },
}));

// No test may open the real phone camera or native frame processor worklets (BR-25).
jest.mock('react-native-worklets-core', () => ({
  Worklets: {
    defaultContext: { createRunAsync: (fn) => fn },
    createRunOnJS: (fn) => fn,
  },
  useSharedValue: (v) => ({ value: v }),
}));

jest.mock('react-native-vision-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Camera: (props) => React.createElement(View, props),
    useCameraDevice: jest.fn(() => ({ id: 'front', position: 'front' })),
    useFrameProcessor: jest.fn(() => jest.fn()),
    useSkiaFrameProcessor: jest.fn(() => jest.fn()),
    VisionCameraProxy: { initFrameProcessorPlugin: jest.fn(() => ({ call: jest.fn(() => []) })) },
  };
});

jest.mock('react-native-vision-camera-face-detector', () => {
  const React = require('react');
  return {
    Camera: (props) => React.createElement('VisionFaceCamera', { testID: 'vision-face-camera', ...props }),
    useFaceDetector: jest.fn(() => ({ detectFaces: jest.fn(() => []), stopListeners: jest.fn() })),
  };
});
