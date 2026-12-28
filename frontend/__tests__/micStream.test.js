// The real micStream with a fake native module: nothing is recorded (BR-20).
jest.unmock('../src/modules/m04_speech_ai/micStream');
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: { RNLiveAudioStream: { init: jest.fn(), start: jest.fn(), stop: jest.fn() } },
  DeviceEventEmitter: { addListener: jest.fn() },
  NativeEventEmitter: jest.fn(),
}));

const { NativeModules, DeviceEventEmitter, NativeEventEmitter } = require('react-native');
const LiveAudioStream = NativeModules.RNLiveAudioStream;
const { micStream } = require('../src/modules/m04_speech_ai/micStream');

let clock = Date.now();
beforeEach(() => {
  jest.useFakeTimers();
  clock += 1e6; // the module remembers when it last stopped, so each test starts later than the last
  jest.setSystemTime(clock);
  Object.values(LiveAudioStream).forEach((f) => f.mockReset());
  DeviceEventEmitter.addListener.mockReset().mockImplementation(() => ({ remove: jest.fn() }));
  LiveAudioStream.init.mockResolvedValue(undefined);
});
afterEach(async () => {
  micStream.stop();
  await jest.advanceTimersByTimeAsync(3000);
  jest.useRealTimers();
});

const settle = (ms = 3000) => jest.advanceTimersByTimeAsync(ms);

test('init never asks for a wav file and start follows init', async () => {
  const p = micStream.start(() => {});
  await settle();
  await p;
  expect(LiveAudioStream.init).toHaveBeenCalledWith(expect.objectContaining({ wavFile: '' }));
  expect(LiveAudioStream.start).toHaveBeenCalledTimes(1);
});

test('Android subscribes directly to device data and removes only its subscription on stop', async () => {
  const handler = jest.fn();
  micStream.start(handler);
  await settle();
  expect(NativeEventEmitter).not.toHaveBeenCalled();
  expect(DeviceEventEmitter.addListener).toHaveBeenCalledWith('data', expect.any(Function));
  const listener = DeviceEventEmitter.addListener.mock.calls[0][1];
  const { remove } = DeviceEventEmitter.addListener.mock.results[0].value;
  listener('abc');
  expect(handler).toHaveBeenCalledWith('abc');
  const stopped = micStream.stop();
  listener('def');
  await stopped;
  expect(handler).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledTimes(1);
});

test('reopening the microphone cannot deliver stale events to either handler', async () => {
  const first = jest.fn();
  const second = jest.fn();
  await micStream.start(first);
  const previous = DeviceEventEmitter.addListener.mock.calls[0][1];
  const restarted = micStream.start(second);
  await settle();
  await restarted;
  expect(DeviceEventEmitter.addListener.mock.results[0].value.remove).toHaveBeenCalledTimes(1);
  previous('late');
  await micStream.stop(first); // delayed cleanup from the previous game
  expect(DeviceEventEmitter.addListener.mock.results[1].value.remove).not.toHaveBeenCalled();
  DeviceEventEmitter.addListener.mock.calls[1][1]('current');
  expect(first).not.toHaveBeenCalled();
  expect(second.mock.calls).toEqual([['current']]);
});

test('a native start failure releases its subscription and allows retry', async () => {
  LiveAudioStream.start.mockImplementationOnce(() => { throw new Error('busy'); });
  await expect(micStream.start(jest.fn())).rejects.toThrow('busy');
  expect(DeviceEventEmitter.addListener.mock.results[0].value.remove).toHaveBeenCalledTimes(1);
  const retry = micStream.start(jest.fn());
  await settle();
  await retry;
  expect(LiveAudioStream.start).toHaveBeenCalledTimes(2);
});

test('iOS uses the recorder’s native emitter and removes the listener on stop', async () => {
  const subscription = { remove: jest.fn() };
  const emitter = { addListener: jest.fn(() => subscription) };
  let ios;
  jest.isolateModules(() => {
    const rn = require('react-native');
    rn.Platform.OS = 'ios';
    rn.NativeEventEmitter.mockImplementation(() => emitter);
    ios = require('../src/modules/m04_speech_ai/micStream').micStream;
    expect(rn.NativeEventEmitter).toHaveBeenCalledWith(rn.NativeModules.RNLiveAudioStream);
  });
  await ios.start(jest.fn());
  expect(emitter.addListener).toHaveBeenCalledWith('data', expect.any(Function));
  await ios.stop();
  expect(subscription.remove).toHaveBeenCalledTimes(1);
});

test('a slow init of a cancelled run cannot interleave with the next run', async () => {
  const order = [];
  let release;
  LiveAudioStream.init.mockImplementationOnce(() => new Promise((r) => { release = () => { order.push('init1-done'); r(); }; }));
  LiveAudioStream.init.mockImplementationOnce(async () => { order.push('init2'); });
  LiveAudioStream.start.mockImplementation(() => order.push('start'));
  LiveAudioStream.stop.mockImplementation(() => order.push('stop'));
  const first = jest.fn();
  const second = jest.fn();
  micStream.start(first);
  await settle();
  micStream.stop(); // cancel while init is still pending
  micStream.start(second);
  await settle();
  expect(order).toEqual([]); // nothing overlaps while the first init is pending
  release();
  await settle();
  expect(order).toEqual(['init1-done', 'stop', 'init2', 'start']);
  DeviceEventEmitter.addListener.mock.calls.at(-1)[1]('x');
  expect(second).toHaveBeenCalledWith('x');
  expect(first).not.toHaveBeenCalled();
});

test('a failed start rejects but later starts still work', async () => {
  LiveAudioStream.init.mockRejectedValueOnce(new Error('busy'));
  const bad = micStream.start(() => {});
  const caught = bad.catch((e) => e.message);
  await settle();
  expect(await caught).toBe('busy');
  const ok = micStream.start(() => {});
  await settle();
  await ok;
  expect(LiveAudioStream.start).toHaveBeenCalledTimes(1);
});
