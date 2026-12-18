/**
 * M04: the phone microphone as a stream of base64 16 kHz mono 16-bit PCM chunks, in memory only (BR-20).
 * Shared by the Whisper recogniser and the blow-the-balloon game. Needs the native module, so jest.setup.js
 * swaps it for a silent fake.
 */
import LiveAudioStream from '@fugood/react-native-audio-pcm-stream';

// audioSource 6 = voice recognition; wavFile '' = never write a file (BR-20).
const OPTIONS = { sampleRate: 16000, channels: 1, bitsPerSample: 16, audioSource: 6, bufferSize: 4096, wavFile: '' };
const SETTLE_MS = 300; // the native read thread frees the old recorder up to one 128 ms buffer after stop()
let onChunk = null;
let stoppedAt = 0;

export const micStream = {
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
