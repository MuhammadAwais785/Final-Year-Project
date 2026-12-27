import { Platform } from 'react-native';
import { createDoctorVoice } from '../src/modules/m02_avatar/doctorVoice';
import { createClipPlayer } from '../src/modules/m02_avatar/clipPlayer';
import { VOICE } from '../src/utils/constants';

const { collectUrduLines } = require('../scripts/urduLines');
const tools = require('../scripts/voiceTools');

const LINE = 'شاباش!';
const CLIP = 1234;

function fakeSpeech() {
  const noSub = () => ({ remove: jest.fn() });
  return {
    getAvailableVoices: jest.fn(async (lang) => [{ identifier: 'local', language: lang === 'ur' ? 'ur-PK' : 'en-US' }]),
    speak: jest.fn(async () => 'u1'),
    stop: jest.fn(async () => {}),
    onFinish: noSub, onStopped: noSub, onError: noSub,
  };
}

// Fake clip player: the test decides when the clip ends.
function fakePlayer({ fail = false } = {}) {
  const calls = [];
  return {
    calls,
    play: jest.fn(async (source, opts) => {
      if (fail) throw new Error('decode failed');
      const handle = { stop: jest.fn() };
      calls.push({ source, opts, handle });
      return handle;
    }),
  };
}

const flush = () => jest.advanceTimersByTimeAsync(0);
beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

describe('Urdu clips in the Doctor voice (FR-5, BR-20)', () => {
  const startOS = Platform.OS;
  beforeAll(() => { Platform.OS = 'android'; });
  afterAll(() => { Platform.OS = startOS; });

  const setup = (playerOptions) => {
    const speech = fakeSpeech();
    const player = fakePlayer(playerOptions);
    const voice = createDoctorVoice(speech, { clips: { [LINE]: CLIP }, player });
    return { speech, player, voice };
  };
  const track = (p) => { const s = { done: false }; p.then(() => { s.done = true; }); return s; };

  test('plays the clip instead of TTS and resolves when it ends', async () => {
    const { speech, player, voice } = setup();
    const state = track(voice.speakLine(LINE, 'ur'));
    await flush();
    expect(player.play).toHaveBeenCalledWith(CLIP, expect.objectContaining({ volume: 1 }));
    expect(speech.speak).not.toHaveBeenCalled();
    expect(state.done).toBe(false); // the mic must not open while the clip plays
    player.play.mock.calls[0][1].onEnd();
    await flush();
    expect(state.done).toBe(true);
  });

  test('uses TTS when the line has no clip', async () => {
    const { speech, player, voice } = setup();
    voice.speakLine('کوئی اور لائن', 'ur');
    await flush();
    expect(player.play).not.toHaveBeenCalled();
    expect(speech.speak).toHaveBeenCalled();
  });

  test('English is never played from clips', async () => {
    const speech = fakeSpeech();
    const player = fakePlayer();
    const voice = createDoctorVoice(speech, { clips: { Hello: CLIP }, player });
    voice.speakLine('Hello', 'en');
    await flush();
    expect(player.play).not.toHaveBeenCalled();
    expect(speech.speak).toHaveBeenCalled();
  });

  test('soft lines play quieter', async () => {
    const { player, voice } = setup();
    voice.speakLine(LINE, 'ur', { soft: true });
    await flush();
    expect(player.play.mock.calls[0][1].volume).toBe(VOICE.SOFT_VOLUME);
  });

  test('stopSpeaking stops the clip and settles the line', async () => {
    const { player, voice } = setup();
    const state = track(voice.speakLine(LINE, 'ur'));
    await flush();
    await voice.stopSpeaking();
    await flush();
    expect(player.calls[0].handle.stop).toHaveBeenCalled();
    expect(state.done).toBe(true);
  });

  test('a new line stops the clip that is still playing', async () => {
    const { player, voice } = setup();
    const first = track(voice.speakLine(LINE, 'ur'));
    await flush();
    voice.speakLine('کوئی اور لائن', 'ur');
    await flush();
    expect(first.done).toBe(true);
    expect(player.calls[0].handle.stop).toHaveBeenCalled();
  });

  test('a clip that cannot play falls back to TTS', async () => {
    const { speech, voice } = setup({ fail: true });
    voice.speakLine(LINE, 'ur');
    await flush();
    expect(speech.speak).toHaveBeenCalled();
  });

  test('resolves after the timeout if the clip never ends', async () => {
    const { player, voice } = setup();
    const state = track(voice.speakLine(LINE, 'ur'));
    await flush();
    await jest.advanceTimersByTimeAsync(VOICE.TIMEOUT_MS);
    expect(state.done).toBe(true);
    expect(player.calls[0].handle.stop).toHaveBeenCalled();
  });
});

describe('clip player', () => {
  test('decodes once, applies the volume and reports the end', async () => {
    const node = { connect: jest.fn(), start: jest.fn(), stop: jest.fn() };
    const gain = { gain: { value: 1 }, connect: jest.fn() };
    const decode = jest.fn(async () => ({ buffer: true }));
    class Ctx { destination = {}; decodeAudioData = decode; createGain = () => gain; createBufferSource = () => node; }
    const player = createClipPlayer(Ctx);
    const onEnd = jest.fn();
    const handle = await player.play(7, { volume: 0.6, onEnd });
    await player.play(7);
    expect(decode).toHaveBeenCalledTimes(1);
    expect(node.start).toHaveBeenCalled();
    handle.stop();
    expect(node.stop).toHaveBeenCalled();
  });

  test('suspends the audio context once the clip ends by itself, once per play', async () => {
    const nodes = [];
    const suspend = jest.fn(async () => {});
    const resume = jest.fn(async () => {});
    class Ctx {
      destination = {};
      suspend = suspend;
      resume = resume;
      decodeAudioData = async () => ({});
      createGain = () => ({ gain: { value: 1 }, connect: jest.fn() });
      createBufferSource = () => { const n = { connect: jest.fn(), start: jest.fn(), stop: jest.fn() }; nodes.push(n); return n; };
    }
    const player = createClipPlayer(Ctx);
    await player.play(1);
    expect(resume).toHaveBeenCalledTimes(1);
    nodes[0].onended();
    nodes[0].onended();
    expect(suspend).toHaveBeenCalledTimes(1);
  });

  test('suspends the audio context after stop(), once per play', async () => {
    const nodes = [];
    const suspend = jest.fn(async () => {});
    class Ctx {
      destination = {};
      suspend = suspend;
      resume = async () => {};
      decodeAudioData = async () => ({});
      createGain = () => ({ gain: { value: 1 }, connect: jest.fn() });
      createBufferSource = () => { const n = { connect: jest.fn(), start: jest.fn(), stop: jest.fn() }; nodes.push(n); return n; };
    }
    const player = createClipPlayer(Ctx);
    const handle = await player.play(1);
    handle.stop();
    handle.stop();
    expect(suspend).toHaveBeenCalledTimes(1);
  });

  test('decodes again after 24 other clips pushed the first one out of the cache', async () => {
    const decode = jest.fn(async () => ({}));
    class Ctx { destination = {}; decodeAudioData = decode; createGain = () => ({ gain: { value: 1 }, connect: jest.fn() }); createBufferSource = () => ({ connect: jest.fn(), start: jest.fn(), stop: jest.fn() }); }
    const player = createClipPlayer(Ctx);
    for (let source = 1; source <= 25; source += 1) await player.play(source);
    expect(decode).toHaveBeenCalledTimes(25);
    await player.play(1);
    expect(decode).toHaveBeenCalledTimes(26);
    await player.play(25);
    expect(decode).toHaveBeenCalledTimes(26);
  });
});

describe('voice generator helpers', () => {
  test('lines: fixed Urdu lines are collected, the name greeting is left to TTS', () => {
    const { lines, leftToTts } = collectUrduLines();
    expect(lines).toEqual(expect.arrayContaining(['صبح بخیر! آئیں کھیلیں!', 'دوپہر بخیر! آئیں کھیلیں!', 'شام بخیر! آئیں کھیلیں!']));
    expect(lines).toContain('شاباش!');
    expect(lines.some((l) => l.includes('{name}'))).toBe(false);
    expect(new Set(lines).size).toBe(lines.length);
    expect(leftToTts).toEqual(['صبح بخیر، {name}! آئیں کھیلیں!', 'دوپہر بخیر، {name}! آئیں کھیلیں!', 'شام بخیر، {name}! آئیں کھیلیں!']);
  });

  test('clip names are short, stable and differ per text', () => {
    expect(tools.clipName('a')).toBe(tools.clipName('a'));
    expect(tools.clipName('a')).not.toBe(tools.clipName('b'));
    expect(tools.clipName('a')).toMatch(/^[0-9a-f]{12}$/);
  });

  test('SSML uses the Pakistani voice, a gentle rate and escapes text', () => {
    const ssml = tools.buildSsml('a < b & c');
    expect(ssml).toContain('ur-PK-UzmaNeural');
    expect(ssml).toContain('rate="-10%"');
    expect(ssml).toContain('a &lt; b &amp; c');
  });

  test('generated module maps exact text to assets, and is valid when empty', () => {
    const src = tools.buildClipsModule([{ text: 'x"y', name: 'abc' }]);
    expect(src).toContain('"x\\"y": require(\'../../../assets/voice/ur/abc.mp3\')');
    expect(tools.buildClipsModule([])).toContain('export default {};');
  });

  test('key file parsing ignores comments and quotes', () => {
    expect(tools.parseKeyFile('# c\nAZURE_SPEECH_KEY="k"\nAZURE_SPEECH_REGION=uaenorth\n')).toEqual({ AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'uaenorth' });
  });
});
