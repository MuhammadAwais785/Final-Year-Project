import { AudioContext } from 'react-native-audio-api';

/**
 * Plays bundled voice clips (require('...mp3')) for the Doctor (FR-5, SI-3). Playback only: nothing is
 * recorded, saved or sent anywhere (BR-20). `AudioContextImpl` is injectable for tests.
 * play(source, { volume, onEnd }) resolves to { stop } once the clip started and rejects if it cannot play;
 * onEnd runs when the clip finishes by itself.
 */
const MAX_CACHED = 24;

export function createClipPlayer(AudioContextImpl = AudioContext) {
  let context = null;
  const buffers = new Map(); // source -> decoded clip, so a replay is instant (oldest dropped after MAX_CACHED)
  let playing = 0;

  return {
    async play(source, { volume = 1, onEnd } = {}) {
      context = context ?? new AudioContextImpl();
      if (!buffers.has(source)) {
        buffers.set(source, await context.decodeAudioData(source));
        if (buffers.size > MAX_CACHED) buffers.delete(buffers.keys().next().value);
      }
      const node = context.createBufferSource();
      node.buffer = buffers.get(source);
      const gain = context.createGain();
      gain.gain.value = volume;
      node.connect(gain);
      gain.connect(context.destination);
      // Suspend the audio context again once nothing plays, so the phone leaves playback mode.
      let ended = false;
      const end = () => {
        if (ended) return;
        ended = true;
        playing -= 1;
        if (playing === 0) Promise.resolve(context.suspend?.()).catch(() => {});
      };
      node.onended = () => { end(); if (onEnd) onEnd(); };
      await context.resume?.();
      playing += 1;
      node.start();
      return { stop: () => { try { node.onended = null; node.stop(); } catch { /* already finished */ } end(); } };
    },
  };
}

export default createClipPlayer();
