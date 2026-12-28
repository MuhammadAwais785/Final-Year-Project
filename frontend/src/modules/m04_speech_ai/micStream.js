/**
 * M04: the phone microphone as a stream of base64 16 kHz mono 16-bit PCM chunks, in memory only (BR-20).
 * Shared by the Whisper recogniser and the blow-the-balloon game. Needs the native module, so jest.setup.js
 * swaps it for a silent fake.
 */
import { DeviceEventEmitter, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { SAMPLE_RATE } from './audioPcm';

// @fugood/react-native-audio-pcm-stream emits device events directly on Android.
// Only its iOS implementation extends RCTEventEmitter and tracks native listeners.
const recorder = NativeModules.RNLiveAudioStream;
const events = Platform.OS === 'ios' && recorder ? new NativeEventEmitter(recorder) : DeviceEventEmitter;

// audioSource 6 = voice recognition; wavFile '' = never write a file (BR-20).
const OPTIONS = { sampleRate: SAMPLE_RATE, channels: 1, bitsPerSample: 16, audioSource: 6, bufferSize: 4096, wavFile: '' };
const SETTLE_MS = 300; // the native read thread frees the old recorder up to one 128 ms buffer after stop()
let subscription = null;
let stoppedAt = 0;
let generation = 0; // a newer start or stop invalidates pending work immediately
let owner = null;
let chain = Promise.resolve(); // start and stop run one after the other, so a slow init never overlaps the next run

const enqueue = (job) => {
  const run = chain.then(job);
  chain = run.catch(() => {}); // a failed start must not block later calls
  return run;
};

async function stopRecorder() {
  try {
    await recorder?.stop();
  } finally {
    stoppedAt = Date.now();
    subscription?.remove();
    subscription = null;
  }
}

export const micStream = {
  start(handler) {
    owner = handler;
    const mine = ++generation;
    return enqueue(async () => {
      if (mine !== generation) return; // cancelled while waiting
      if (!recorder) throw new Error('Native microphone module is unavailable');
      if (subscription) await stopRecorder();
      const wait = SETTLE_MS - (Date.now() - stoppedAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (mine !== generation) return;
      await recorder.init(OPTIONS);
      if (mine !== generation) return; // stopped during init
      try {
        const current = events.addListener('data', (b64) => {
          if (mine === generation && subscription === current) handler(b64);
        });
        subscription = current;
        await recorder.start();
      } catch (error) {
        await stopRecorder();
        throw error;
      }
    });
  },
  stop(handler) {
    // A cancelled start may settle after the next game has taken the recorder.
    if (handler && handler !== owner) return Promise.resolve();
    owner = null;
    generation += 1; // Drop late chunks immediately, even while the native stop is queued.
    return enqueue(stopRecorder);
  },
};
