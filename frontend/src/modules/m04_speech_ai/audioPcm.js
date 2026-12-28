/* eslint-disable no-bitwise -- base64 decoding needs bit shifts */
/**
 * M04 — Speech AI: in-memory PCM helpers (BR-20: audio lives only in RAM, never written or logged).
 * Input is 16 kHz, mono, signed 16-bit little-endian PCM, the format the recorder streams as base64.
 */

import { SPEECH_AUDIO } from '../../utils/constants';

export const SAMPLE_RATE = 16000;
// A 20 ms frame is long enough for a stable loudness reading, short enough to time a short sound.
const FRAME_SAMPLES = 320;
const FRAME_MS = 20;
export const FRAME_BYTES = FRAME_SAMPLES * 2;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX = {};
for (let i = 0; i < B64.length; i++) B64_INDEX[B64[i]] = i;

/** base64 text → bytes (React Native has no Buffer). */
export function base64ToBytes(text) {
  const clean = String(text || '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64_INDEX[clean[i]];
    const b = B64_INDEX[clean[i + 1]];
    const c = clean[i + 2] === undefined ? undefined : B64_INDEX[clean[i + 2]];
    const d = clean[i + 3] === undefined ? undefined : B64_INDEX[clean[i + 3]];
    const n = (a << 18) | (b << 12) | ((c || 0) << 6) | (d || 0);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (c !== undefined && o < out.length) out[o++] = (n >> 8) & 255;
    if (d !== undefined && o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** Join byte chunks into one Uint8Array that owns its own buffer (needed for transcribeData). */
export function concatChunks(chunks) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const pcm = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    pcm.set(c, offset);
    offset += c.length;
  }
  return pcm;
}

/**
 * Loudness facts about a recording.
 * The first and last boundaries refer to the original stream. Reuse them
 * for trimming and timing so all three operations use the same frames.
 *   durationMs = time of voiced frames; avgRms = mean RMS of voiced frames (0-1); peakRms = loudest frame.
 */
export function computeAudioStats(pcm, voicedRms = SPEECH_AUDIO.VOICED_RMS) {
  const samples = Math.floor(pcm.length / 2);
  const view = new DataView(pcm.buffer, pcm.byteOffset, samples * 2);
  let voicedFrames = 0;
  let firstVoicedMs = null;
  let lastVoicedMs = null;
  let voicedRmsSum = 0;
  let peakRms = 0;
  for (let off = 0; off + FRAME_BYTES <= samples * 2; off += FRAME_BYTES) {
    const rms = frameRms(view, off);
    if (rms > peakRms) peakRms = rms;
    if (rms >= voicedRms) {
      voicedFrames += 1;
      lastVoicedMs = (off / FRAME_BYTES + 1) * FRAME_MS;
      if (firstVoicedMs === null) firstVoicedMs = lastVoicedMs - FRAME_MS;
      voicedRmsSum += rms;
    }
  }
  return {
    totalMs: Math.round((samples / SAMPLE_RATE) * 1000),
    durationMs: voicedFrames * FRAME_MS,
    firstVoicedMs, lastVoicedMs,
    avgRms: voicedFrames ? voicedRmsSum / voicedFrames : 0,
    peakRms,
  };
}

/** RMS (0-1) of `count` 16-bit samples starting at `byteOffset` in `view` (default: one 20 ms frame). */
function frameRms(view, byteOffset, count = FRAME_SAMPLES) {
  if (count <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const v = view.getInt16(byteOffset + i * 2, true) / 32768;
    sum += v * v;
  }
  return Math.sqrt(sum / count);
}

/** RMS (0-1) of a whole chunk of PCM bytes: one loudness reading per chunk (blow-the-balloon game). */
export function chunkRms(bytes) {
  const samples = Math.floor(bytes.length / 2);
  return frameRms(new DataView(bytes.buffer, bytes.byteOffset, samples * 2), 0, samples);
}

/**
 * Feed each recorded chunk; returns true once the child has spoken and then gone quiet.
 * Chunks need not line up with frames: a partial frame is carried over to the next chunk.
 */
export function createEndOfSpeech({ voicedRms, startFrames, minSpeechMs, endSilenceMs, onSpeechStart }) {
  let carry = new Uint8Array(0);
  let frames = 0;
  let run = 0;
  let started = false;
  let spanMs = 0;
  let silenceMs = 0;
  return function push(bytes) {
    const buf = carry.length ? concatChunks([carry, bytes]) : bytes;
    const view = new DataView(buf.buffer, buf.byteOffset, buf.length);
    let off = 0;
    for (; off + FRAME_BYTES <= buf.length; off += FRAME_BYTES) {
      frames += 1;
      const voiced = frameRms(view, off) >= voicedRms;
      if (!started) {
        run = voiced ? run + 1 : 0;
        if (run >= startFrames) {
          started = true;
          spanMs = run * FRAME_MS;
          onSpeechStart?.((frames - run) * FRAME_MS);
        }
        continue;
      }
      if (voiced) {
        spanMs += silenceMs + FRAME_MS;
        silenceMs = 0;
      } else {
        silenceMs += FRAME_MS;
      }
      if (silenceMs >= endSilenceMs && spanMs >= minSpeechMs) {
        carry = new Uint8Array(0);
        return true;
      }
    }
    carry = buf.slice(off);
    return false;
  };
}

/**
 * Cut the recording to the voiced span plus padding each side (faster transcription).
 * Never shorter than minMs: extra audio is taken from around the span. Returns a new array (own buffer).
 */
export function trimToVoiced(
  pcm,
  { padMs = SPEECH_AUDIO.TRIM_PAD_MS, minMs = SPEECH_AUDIO.MIN_TRIM_MS, voicedRms, stats } = {},
) {
  const samples = Math.floor(pcm.length / 2);
  const { firstVoicedMs, lastVoicedMs } = stats ?? computeAudioStats(pcm, voicedRms);
  if (firstVoicedMs === null) return pcm.slice(0, samples * 2);
  const perMs = SAMPLE_RATE / 1000;
  let start = Math.max(0, firstVoicedMs * perMs - Math.round(padMs * perMs));
  let end = Math.min(samples, lastVoicedMs * perMs + Math.round(padMs * perMs));
  const minSamples = Math.min(samples, Math.round(minMs * perMs));
  let missing = minSamples - (end - start);
  if (missing > 0) {
    const before = Math.min(start, Math.ceil(missing / 2));
    start -= before;
    end = Math.min(samples, end + (missing - before));
    missing = minSamples - (end - start);
    if (missing > 0) start = Math.max(0, start - missing);
  }
  return pcm.slice(start * 2, end * 2);
}
