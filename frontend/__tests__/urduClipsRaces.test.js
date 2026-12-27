import { Platform } from 'react-native';
import { createDoctorVoice } from '../src/modules/m02_avatar/doctorVoice';
import { createClipPlayer } from '../src/modules/m02_avatar/clipPlayer';

const LINE = 'شاباش!';
const CLIP = 99;

function fakeSpeech() {
  const noSub = () => ({ remove: jest.fn() });
  return {
    getAvailableVoices: jest.fn(async () => [{ identifier: 'local', language: 'ur-PK' }]),
    speak: jest.fn(async () => 'u1'),
    stop: jest.fn(async () => {}),
    onFinish: noSub, onStopped: noSub, onError: noSub,
  };
}

// Player whose play() stays loading until the test settles it.
function slowPlayer() {
  const pending = [];
  return {
    pending,
    play: jest.fn(() => new Promise((resolve, reject) => pending.push({ resolve, reject }))),
  };
}

const flush = () => jest.advanceTimersByTimeAsync(0);
const track = (p) => { const s = { done: false }; p.then(() => { s.done = true; }); return s; };

describe('Urdu clip races (FR-5, SI-3)', () => {
  const startOS = Platform.OS;
  beforeAll(() => { Platform.OS = 'android'; });
  afterAll(() => { Platform.OS = startOS; });
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

  test('stop while the clip is still loading: the clip is stopped once it starts and TTS never speaks', async () => {
    const speech = fakeSpeech();
    const player = slowPlayer();
    const voice = createDoctorVoice(speech, { clips: { [LINE]: CLIP }, player });
    const state = track(voice.speakLine(LINE, 'ur'));
    await flush();
    await voice.stopSpeaking();
    await flush();
    expect(state.done).toBe(true);
    const handle = { stop: jest.fn() };
    player.pending[0].resolve(handle);
    await flush();
    expect(handle.stop).toHaveBeenCalled();
    expect(speech.speak).not.toHaveBeenCalled();
  });

  test('a decode error after the line was stopped does not fall back to TTS (no late speech)', async () => {
    const speech = fakeSpeech();
    const player = slowPlayer();
    const voice = createDoctorVoice(speech, { clips: { [LINE]: CLIP }, player });
    voice.speakLine(LINE, 'ur');
    await flush();
    await voice.stopSpeaking();
    player.pending[0].reject(new Error('decode failed'));
    await flush();
    expect(speech.speak).not.toHaveBeenCalled();
  });

  test('two clip lines in a row: the first is settled and only the second keeps playing', async () => {
    const speech = fakeSpeech();
    const player = slowPlayer();
    const other = 'میری طرح بولیں!';
    const voice = createDoctorVoice(speech, { clips: { [LINE]: CLIP, [other]: CLIP + 1 }, player });
    const first = track(voice.speakLine(LINE, 'ur'));
    const second = track(voice.speakLine(other, 'ur'));
    await flush();
    expect(first.done).toBe(true);
    expect(second.done).toBe(false);
    expect(player.play).toHaveBeenLastCalledWith(CLIP + 1, expect.anything());
    player.pending.forEach(({ resolve }) => resolve({ stop: jest.fn() }));
    await flush();
    expect(speech.speak).not.toHaveBeenCalled();
  });
});

describe('clip player errors', () => {
  test('a clip that fails to decode rejects and is not cached, so a later try decodes again', async () => {
    const decode = jest.fn().mockRejectedValueOnce(new Error('bad file')).mockResolvedValue({});
    const node = { connect: jest.fn(), start: jest.fn(), stop: jest.fn() };
    class Ctx { destination = {}; decodeAudioData = decode; createGain = () => ({ gain: { value: 1 }, connect: jest.fn() }); createBufferSource = () => node; }
    const player = createClipPlayer(Ctx);
    await expect(player.play(3)).rejects.toThrow('bad file');
    await player.play(3);
    expect(decode).toHaveBeenCalledTimes(2);
    expect(node.start).toHaveBeenCalledTimes(1);
  });

  test('onEnd runs when the clip finishes by itself, but not after stop()', async () => {
    const nodes = [];
    class Ctx {
      destination = {};
      decodeAudioData = async () => ({});
      createGain = () => ({ gain: { value: 1 }, connect: jest.fn() });
      createBufferSource = () => { const n = { connect: jest.fn(), start: jest.fn(), stop: jest.fn() }; nodes.push(n); return n; };
    }
    const player = createClipPlayer(Ctx);
    const onEnd = jest.fn();
    await player.play(1, { onEnd });
    nodes[0].onended();
    expect(onEnd).toHaveBeenCalledTimes(1);
    const handle = await player.play(1, { onEnd });
    handle.stop();
    expect(nodes[1].onended).toBeNull();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
