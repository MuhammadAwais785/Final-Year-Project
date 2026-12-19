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
let generation = 0; // bumped by stop(): a start requested before it must not turn the mic on afterwards
let chain = Promise.resolve(); // start and stop run one after the other, so a slow init never overlaps the next run

const enqueue = (job) => {
  const run = chain.then(job);
  chain = run.catch(() => {}); // a failed start must not block later calls
  return run;
};

export const micStream = {
  start(handler) {
    const mine = generation;
    return enqueue(async () => {
      if (mine !== generation) return; // cancelled while waiting
      const wait = SETTLE_MS - (Date.now() - stoppedAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (mine !== generation) return;
      await LiveAudioStream.init(OPTIONS); // a new recorder every time; rejects if the mic is busy
      if (mine !== generation) return; // stopped during init: the queued stop() releases the recorder
      LiveAudioStream.on('data', (b64) => onChunk && onChunk(b64)); // replaces the previous listener
      onChunk = handler;
      LiveAudioStream.start();
    });
  },
  stop() {
    generation += 1;
    onChunk = null; // no more chunks reach the old run, even if the native stop is still queued
    return enqueue(async () => {
      stoppedAt = Date.now();
      LiveAudioStream.stop(); // void on Android
    });
  },
};
