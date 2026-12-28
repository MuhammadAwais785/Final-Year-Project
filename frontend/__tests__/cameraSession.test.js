import { AppState, NativeEventEmitter, NativeModules } from 'react-native';
import { loadConsent } from '../src/modules/m01_onboarding/consentStore';
import { hasCameraPermission } from '../src/utils/permissions';
import { openCameraSession } from '../src/modules/m05_vision_ai/cameraSession';

jest.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: jest.fn() },
  NativeModules: { AttentionCamera: { start: jest.fn(), stop: jest.fn() } },
  NativeEventEmitter: jest.fn(),
}));
jest.mock('../src/modules/m01_onboarding/consentStore', () => ({
  loadConsent: jest.fn(), subscribeConsent: jest.fn(() => jest.fn()),
}));
jest.mock('../src/utils/permissions', () => ({ hasCameraPermission: jest.fn() }));

const camera = NativeModules.AttentionCamera;
const handlers = () => ({ onObservation: jest.fn(), onReset: jest.fn(), onStatus: jest.fn() });
let receive;
let changeState;
let close;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  loadConsent.mockResolvedValue({ cameraAllowed: true, audioLocalAllowed: true });
  hasCameraPermission.mockResolvedValue(true);
  AppState.addEventListener.mockImplementation((_, callback) => {
    changeState = callback;
    return { remove: jest.fn() };
  });
  NativeEventEmitter.mockImplementation(() => ({
    addListener: (_, listener) => {
      receive = listener;
      return { remove: jest.fn() };
    },
  }));
});

afterEach(() => {
  close?.();
  jest.useRealTimers();
});

test('a second game supersedes the first, including late events and cleanup', async () => {
  const first = handlers();
  const second = handlers();
  const stopFirst = openCameraSession('one', first);
  await jest.advanceTimersByTimeAsync(0);
  const oldListener = receive;
  const [oldToken] = camera.start.mock.calls[0];
  close = openCameraSession('two', second);
  await jest.advanceTimersByTimeAsync(0);
  const [token] = camera.start.mock.calls[1];
  stopFirst();
  expect(camera.stop).toHaveBeenCalledTimes(1);
  expect(camera.stop).toHaveBeenCalledWith(oldToken);
  const stale = { at: Date.now(), token: oldToken, yaw: 30 };
  oldListener(stale);
  receive(stale);
  expect(first.onObservation).not.toHaveBeenCalled();
  expect(second.onObservation).not.toHaveBeenCalled();
  receive({ at: Date.now(), token, yaw: 15 });
  expect(second.onObservation).toHaveBeenCalledTimes(1);
});

test('backgrounding invalidates observations and foregrounding rechecks permission', async () => {
  const game = handlers();
  close = openCameraSession('one', game);
  await jest.advanceTimersByTimeAsync(0);
  const [token] = camera.start.mock.calls[0];
  changeState('background');
  expect(camera.stop).toHaveBeenCalledWith(token);
  receive({ at: Date.now(), token, yaw: 20 });
  expect(game.onObservation).not.toHaveBeenCalled();
  hasCameraPermission.mockResolvedValue(false);
  changeState('active');
  await jest.advanceTimersByTimeAsync(0);
  expect(game.onStatus).toHaveBeenLastCalledWith('phoneOff');
  expect(camera.start).toHaveBeenCalledTimes(1);
});

test('lost faces interrupt immediately, sustained loss shows a notice and a stall releases capture', async () => {
  const game = handlers();
  close = openCameraSession('one', game);
  await jest.advanceTimersByTimeAsync(0);
  const [token] = camera.start.mock.calls[0];
  const sample = (faceState) => receive({ at: Date.now(), token, faceState, yaw: 35 });
  receive({ at: Date.now() - 2000, token, yaw: 45 });
  expect(game.onObservation).not.toHaveBeenCalled();
  sample('single');
  game.onReset.mockClear();
  jest.advanceTimersByTime(250);
  sample('multiple');
  expect(game.onReset).toHaveBeenCalledTimes(1);
  expect(game.onStatus).toHaveBeenLastCalledWith('on');
  jest.advanceTimersByTime(2000);
  expect(game.onStatus).toHaveBeenLastCalledWith('unreliable');
  sample('single');
  expect(game.onStatus).toHaveBeenLastCalledWith('on');
  expect(game.onObservation).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(8000);
  expect(camera.stop).toHaveBeenCalledWith(token);
  expect(game.onStatus).toHaveBeenLastCalledWith('unavailable');
});
