// The real micStream with a fake native module: nothing is recorded (BR-20).
jest.unmock('../src/modules/m04_speech_ai/micStream');
jest.mock('@fugood/react-native-audio-pcm-stream', () => ({
  __esModule: true,
  default: { init: jest.fn(), on: jest.fn(), start: jest.fn(), stop: jest.fn() },
}));

const LiveAudioStream = require('@fugood/react-native-audio-pcm-stream').default;
const { micStream } = require('../src/modules/m04_speech_ai/micStream');

let clock = Date.now();
beforeEach(() => {
  jest.useFakeTimers();
  clock += 1e6; // the module remembers when it last stopped, so each test starts later than the last
  jest.setSystemTime(clock);
  Object.values(LiveAudioStream).forEach((f) => f.mockReset());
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

test('chunks reach the handler until stop', async () => {
  const handler = jest.fn();
  micStream.start(handler);
  await settle();
  const listener = LiveAudioStream.on.mock.calls[0][1];
  listener('abc');
  expect(handler).toHaveBeenCalledWith('abc');
  micStream.stop();
  listener('def');
  expect(handler).toHaveBeenCalledTimes(1);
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
  LiveAudioStream.on.mock.calls.at(-1)[1]('x');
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
