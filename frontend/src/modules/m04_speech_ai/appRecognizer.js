/**
 * M04 — Speech AI: the real recogniser wired to the phone (bundled tiny models + microphone stream).
 * Kept apart from whisperEngine.js so Jest can test the engine without native modules;
 * jest.setup.js swaps this module for the mock recogniser.
 */

// whisper.rn 0.7.4 exports ./index through its wildcard but omits the package root.
import { initWhisper } from 'whisper.rn/index';
import { micStream as audioStream } from './micStream';
import { createLanguageContexts, createWhisperRecognizer } from './whisperEngine';

// Quantised tiny models, ~31 MB each, fine-tuned for short answers (see README: models and data).
// The Urdu one understands no English, and the English one no Urdu.
const MODELS = {
  en: require('../../../assets/models/ggml-tiny-en-q5_1.bin'),
  ur: require('../../../assets/models/ggml-tiny-ur-q5_1.bin'),
};

export const appRecognizer = createWhisperRecognizer({
  getContext: createLanguageContexts({ initWhisper, modelAssets: MODELS }),
  audioStream,
});
