import { base64ToBytes, chunkRms } from '../m04_speech_ai/audioPcm';

/**
 * Loudness from the microphone, one reading per PCM chunk (16 kHz mono 16-bit). No speech model is involved.
 * BR-20: each chunk is turned into a number and dropped; audio is never kept, saved or logged.
 * `audioStream` is { start(onChunk(base64)), stop() }; `now` is injectable for tests.
 */
export function createMicLevel({ audioStream, now = Date.now }) {
  let run = 0; // bumped by every start/stop, so a late chunk or a late start of an old run is ignored

  return {
    /** Resolves once the mic is open; rejects if it cannot start. onLevel(rms 0-1, timestampMs). */
    async start(onLevel) {
      const mine = ++run;
      await audioStream.start((b64) => {
        if (run !== mine) return;
        onLevel(chunkRms(base64ToBytes(b64)), now());
      });
      if (run !== mine) { // stopped while the recorder was starting
        try { audioStream.stop(); } catch (_) { /* already stopped */ }
      }
    },
    stop() {
      run += 1;
      try { audioStream.stop(); } catch (_) { /* already stopped */ }
    },
  };
}
