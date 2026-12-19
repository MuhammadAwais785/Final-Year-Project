/**
 * M04 — Speech AI: the real recogniser wired to the phone (bundled tiny model + microphone stream).
 * Kept apart from whisperEngine.js so Jest can test the engine without native modules;
 * jest.setup.js swaps this module for the mock recogniser.
 */

import { initWhisper } from 'whisper.rn';
import { micStream as audioStream } from './micStream';
import { createLazyWhisperContext, createWhisperRecognizer } from './whisperEngine';

// ~31 MB multilingual tiny model, quantised; loads in ~0.4 s. The base model was 2x slower.
const MODEL = require('../../../assets/models/ggml-tiny-q5_1.bin');

export const appRecognizer = createWhisperRecognizer({
  getContext: createLazyWhisperContext({ initWhisper, modelAsset: MODEL }),
  audioStream,
});
