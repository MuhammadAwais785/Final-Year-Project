/**
 * M04 — Speech AI: the real recogniser wired to the phone (bundled tiny model + microphone stream).
 * Kept apart from whisperEngine.js so Jest can test the engine without native modules;
 * jest.setup.js swaps this module for the mock recogniser.
 */

import LiveAudioStream from '@fugood/react-native-audio-pcm-stream';
import { initWhisper } from 'whisper.rn';
import { createLazyWhisperContext, createWhisperRecognizer } from './whisperEngine';

// ~31 MB multilingual tiny model, quantised; loads in ~0.4 s. The base model was 2x slower.
const MODEL = require('../../../assets/models/ggml-tiny-q5_1.bin');

// audioSource 6 = voice recognition; wavFile '' = never write a file (BR-20).
const OPTIONS = { sampleRate: 16000, channels: 1, bitsPerSample: 16, audioSource: 6, bufferSize: 4096, wavFile: '' };
const SETTLE_MS = 300; // the native read thread frees the old recorder up to one 128 ms buffer after stop()
let onChunk = null;
let stoppedAt = 0;
const audioStream = {
  async start(handler) {
    const wait = SETTLE_MS - (Date.now() - stoppedAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    await LiveAudioStream.init(OPTIONS); // a new recorder every time; rejects if the mic is busy
    LiveAudioStream.on('data', (b64) => onChunk && onChunk(b64)); // replaces the previous listener
    onChunk = handler;
    LiveAudioStream.start();
  },
  stop() {
    onChunk = null;
    stoppedAt = Date.now();
    LiveAudioStream.stop(); // void on Android
  },
};

export const appRecognizer = createWhisperRecognizer({
  getContext: createLazyWhisperContext({ initWhisper, modelAsset: MODEL }),
  audioStream,
});
