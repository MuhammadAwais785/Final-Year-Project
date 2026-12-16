import { base64ToBytes, computeAudioStats, concatChunks, createEndOfSpeech, trimToVoiced } from '../src/modules/m04_speech_ai/audioPcm';
import { SPEECH_AUDIO } from '../src/utils/constants';
import { cleanTranscript, isNoiseOnly } from '../src/modules/m04_speech_ai/transcript';

/** PCM of `ms` milliseconds at constant amplitude (0-1), as bytes. */
function tone(ms, amp) {
  const n = Math.round(ms * 16);
  const buf = new Uint8Array(n * 2);
  const view = new DataView(buf.buffer);
  for (let i = 0; i < n; i++) view.setInt16(i * 2, Math.round(amp * 32767) * (i % 2 ? -1 : 1), true);
  return buf;
}

describe('base64ToBytes / concatChunks', () => {
  test('decodes with and without padding', () => {
    expect(Array.from(base64ToBytes('AQID'))).toEqual([1, 2, 3]);
    expect(Array.from(base64ToBytes('AQI='))).toEqual([1, 2]);
    expect(Array.from(base64ToBytes('AQ=='))).toEqual([1]);
    expect(base64ToBytes('').length).toBe(0);
  });
  test('concatenates into one fresh buffer', () => {
    const out = concatChunks([new Uint8Array([1, 2]), new Uint8Array([3])]);
    expect(Array.from(out)).toEqual([1, 2, 3]);
    expect(out.byteOffset).toBe(0);
  });
});

describe('computeAudioStats', () => {
  test('silence has no voiced time', () => {
    const s = computeAudioStats(tone(1000, 0));
    expect(s.durationMs).toBe(0);
    expect(s.totalMs).toBe(1000);
  });
  test('measures voiced duration and loudness', () => {
    const s = computeAudioStats(concatChunks([tone(500, 0), tone(600, 0.2)]));
    expect(s.durationMs).toBeGreaterThanOrEqual(580);
    expect(s.durationMs).toBeLessThanOrEqual(620);
    expect(s.avgRms).toBeCloseTo(0.2, 1);
    expect(s.peakRms).toBeCloseTo(0.2, 1);
  });
  test('empty input is safe', () => {
    expect(computeAudioStats(new Uint8Array(0)).durationMs).toBe(0);
  });
});

describe('cleanTranscript', () => {
  test('removes noise tokens and punctuation', () => {
    expect(cleanTranscript(' Apple. ')).toBe('Apple');
    expect(cleanTranscript('[BLANK_AUDIO]')).toBe('');
    expect(cleanTranscript('(music) cat *cough*')).toBe('cat');
    expect(cleanTranscript('سیب۔')).toBe('سیب');
    expect(cleanTranscript(undefined)).toBe('');
  });
  test('isNoiseOnly', () => {
    expect(isNoiseOnly('[BLANK_AUDIO]')).toBe(true);
    expect(isNoiseOnly('')).toBe(false);
    expect(isNoiseOnly('apple')).toBe(false);
  });
});

describe('createEndOfSpeech', () => {
  const params = {
    voicedRms: SPEECH_AUDIO.VOICED_RMS,
    startFrames: SPEECH_AUDIO.START_FRAMES,
    minSpeechMs: SPEECH_AUDIO.MIN_SPEECH_MS,
    endSilenceMs: SPEECH_AUDIO.END_SILENCE_MS,
  };

  /** Feed `bytes` in `size`-byte pieces; true if the end was reported at any point. */
  function ended(bytes, size = bytes.length) {
    const push = createEndOfSpeech(params);
    let result = false;
    for (let off = 0; off < bytes.length; off += size) {
      if (push(bytes.slice(off, off + size))) result = true;
    }
    return result;
  }

  test('speech then 800 ms of quiet ends the recording', () => {
    expect(ended(concatChunks([tone(1000, 0.2), tone(800, 0)]))).toBe(true);
  });
  test('a 40 ms blip followed by silence does not count as speech', () => {
    expect(ended(concatChunks([tone(40, 0.2), tone(1000, 0)]))).toBe(false);
  });
  test('silence only never ends (the listen cap ends it instead)', () => {
    expect(ended(tone(2000, 0))).toBe(false);
  });
  test('same result whether fed as one chunk or 4096-byte chunks', () => {
    const bytes = concatChunks([tone(1000, 0.2), tone(800, 0)]);
    expect(ended(bytes, 4096)).toBe(ended(bytes));
    expect(ended(bytes, 4096)).toBe(true);
  });
});

describe('trimToVoiced', () => {
  const clip = (...parts) => concatChunks(parts);
  test('keeps the voiced span plus 250 ms each side', () => {
    const out = trimToVoiced(clip(tone(2000, 0), tone(1000, 0.1), tone(2000, 0)));
    expect(out.length / 32).toBeCloseTo(1500, -1);
  });
  test('never shorter than 1 s: a short word is padded from the surrounding audio', () => {
    const out = trimToVoiced(clip(tone(2000, 0), tone(200, 0.1), tone(2000, 0)));
    expect(out.length / 32).toBe(1000);
  });
  test('short clip stays whole; silence is returned as is', () => {
    expect(trimToVoiced(tone(600, 0.1)).length).toBe(tone(600, 0.1).length);
    expect(trimToVoiced(tone(1500, 0)).length).toBe(tone(1500, 0).length);
  });
  test('returns a copy with its own buffer', () => {
    const out = trimToVoiced(clip(tone(1000, 0), tone(500, 0.1), tone(1000, 0)));
    expect(out.byteOffset).toBe(0);
    expect(out.buffer.byteLength).toBe(out.length);
  });
});
