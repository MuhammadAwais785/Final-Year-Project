import { base64ToBytes, chunkRms } from '../m04_speech_ai/audioPcm';

/**
 * Loudness from the microphone, one reading per PCM chunk (16 kHz mono 16-bit). No speech model is involved.
 * BR-20: each chunk is turned into a number and dropped; audio is never kept, saved or logged.
 * Pass the same handler to stop so late cleanup cannot stop a newer recorder.
 */
export function createMicLevel({ audioStream, now = Date.now }) {
  let current;

  async function release(run) {
    run.active = false;
    try {
      await audioStream.stop(run.handler);
    } catch {
      // Ignore late chunks even if native cleanup fails.
    }
  }

  return {
    /** Resolves once the mic is open; rejects if it cannot start. onLevel(rms 0-1, timestampMs). */
    async start(onLevel) {
      const run = { active: true };
      current = run;
      run.handler = (b64) => {
        if (current !== run || !run.active) return;
        onLevel(chunkRms(base64ToBytes(b64)), now());
      };
      try {
        await audioStream.start(run.handler);
      } catch (error) {
        await release(run);
        throw error;
      }
      if (current !== run || !run.active) await release(run);
    },
    stop() {
      if (current) return release(current);
    },
  };
}
