import { SPEECH_AUDIO } from '../../utils/constants';
import { base64ToBytes, concatChunks, createEndOfSpeech, FRAME_BYTES } from './audioPcm';

// One microphone window. A missing stream and a recording of silence are
// different outcomes. Only the latter can be a child's no-response attempt.
export function createSpeechCapture({ audioStream, listenMs, onPhase, setTimer, clearTimer, clock }) {
  const chunks = [];
  let cancelled = false;
  let streaming = false;
  let timer = null;
  let responseMs = null;
  let lastChunkAt = null;
  let end;
  const ended = new Promise((resolve) => { end = resolve; });
  const endOfSpeech = createEndOfSpeech({
    onSpeechStart: (ms) => { responseMs = Math.min(ms, listenMs); },
    voicedRms: SPEECH_AUDIO.VOICED_RMS,
    startFrames: SPEECH_AUDIO.START_FRAMES,
    minSpeechMs: SPEECH_AUDIO.MIN_SPEECH_MS,
    endSilenceMs: SPEECH_AUDIO.END_SILENCE_MS,
  });

  function onChunk(data) {
    if (!streaming || cancelled || typeof data !== 'string') return;
    const arrived = clock?.();
    const bytes = base64ToBytes(data);
    if (!bytes.length) return;
    lastChunkAt = arrived;
    chunks.push(bytes);
    if (endOfSpeech(bytes)) end();
  }

  async function stop() {
    streaming = false;
    await audioStream.stop(onChunk);
  }

  function cancel() {
    cancelled = true;
    if (timer !== null) clearTimer(timer);
    chunks.length = 0;
    end();
    if (streaming) stop().catch(() => {});
  }

  async function record() {
    streaming = true;
    await audioStream.start(onChunk);
    if (cancelled) {
      // The native recorder may only now have opened. Release this owner only.
      await stop();
      return null;
    }
    onPhase?.('listening');
    if (cancelled) return null;
    timer = setTimer(end, listenMs);
    await ended;
    if (cancelled) return null;
    clearTimer(timer);
    timer = null;
    await stop();
    if (cancelled) return null;
    const pcm = concatChunks(chunks);
    chunks.length = 0;
    return pcm.length >= FRAME_BYTES ? { pcm, responseMs, lastChunkAt } : null;
  }

  return { record, cancel, bufferedChunks: () => chunks.length };
}
