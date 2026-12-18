/* global Buffer */
import { createMicLevel } from '../src/modules/m03_games/micLevel';
import { balloonScale, nextFill } from '../src/modules/m03_games/blowBalloon';
import { BLOW } from '../src/utils/constants';

// A chunk of 16-bit PCM at constant amplitude, as base64 (what the recorder streams).
const chunk = (amp, samples = 2048) => Buffer.from(new Int16Array(samples).fill(Math.round(amp * 32768)).buffer).toString('base64');

function fakeStream() {
  const s = { handler: null, start: jest.fn(async (h) => { s.handler = h; }), stop: jest.fn() };
  return s;
}

describe('createMicLevel (BR-20: chunks become numbers and are dropped)', () => {
  test('reports the RMS of each chunk with a timestamp', async () => {
    const stream = fakeStream();
    const onLevel = jest.fn();
    await createMicLevel({ audioStream: stream, now: () => 42 }).start(onLevel);
    stream.handler(chunk(0.5));
    stream.handler(chunk(0));
    expect(onLevel.mock.calls[0][0]).toBeCloseTo(0.5, 2);
    expect(onLevel.mock.calls[0][1]).toBe(42);
    expect(onLevel.mock.calls[1][0]).toBe(0);
  });

  test('stop() stops the stream and ignores later chunks', async () => {
    const stream = fakeStream();
    const onLevel = jest.fn();
    const mic = createMicLevel({ audioStream: stream });
    await mic.start(onLevel);
    mic.stop();
    stream.handler(chunk(0.5));
    expect(stream.stop).toHaveBeenCalled();
    expect(onLevel).not.toHaveBeenCalled();
  });

  test('stop() before the recorder is up closes it once it opens', async () => {
    let open;
    const stream = { start: jest.fn((h) => new Promise((r) => { stream.handler = h; open = r; })), stop: jest.fn() };
    const mic = createMicLevel({ audioStream: stream });
    const p = mic.start(jest.fn());
    mic.stop();
    stream.stop.mockClear();
    open();
    await p;
    expect(stream.stop).toHaveBeenCalledTimes(1);
  });

  test('an empty chunk reads as silence', async () => {
    const stream = fakeStream();
    const onLevel = jest.fn();
    await createMicLevel({ audioStream: stream }).start(onLevel);
    stream.handler('');
    expect(onLevel).toHaveBeenCalledWith(0, expect.any(Number));
  });
});

describe('nextFill', () => {
  test('grows while blowing: FILL_MS of steady blowing fills it', () => {
    let f = 0;
    for (let i = 0; i < BLOW.FILL_MS / 125; i++) f = nextFill(f, BLOW.THRESHOLD_RMS, 125);
    expect(f).toBeCloseTo(1, 5);
  });
  test('shrinks slowly below the threshold and never below 0', () => {
    expect(nextFill(0.5, 0.01, 125)).toBeLessThan(0.5);
    expect(nextFill(0.5, 0.01, 125)).toBeGreaterThan(0.5 - 125 / BLOW.FILL_MS);
    expect(nextFill(0, 0, 125)).toBe(0);
  });
  test('a long gap is capped and the fill stays within 0-1', () => {
    expect(nextFill(0, 1, 60000)).toBeLessThan(0.2);
    expect(nextFill(0.99, 1, 300)).toBe(1);
  });
  test('scale goes from small to full', () => {
    expect(balloonScale(0)).toBeCloseTo(0.4);
    expect(balloonScale(1)).toBeCloseTo(1);
  });
});
