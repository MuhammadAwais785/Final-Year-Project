import { AppState } from 'react-native';
import { natureAudio } from '../../assets/sounds/natureAudio';
import clipPlayer from '../m02_avatar/clipPlayer';

// One second, whole periods. The same player fades this in if decoding fails.
function softTone(context) {
  const length = context.sampleRate;
  const buffer = context.createBuffer(1, length, length);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = Math.sin(2 * Math.PI * 220 * i / length);
  return buffer;
}

// The parent hears the same local clip, gain and gradual start as the child.
// Only an actual break may substitute a tone for an unavailable recording.
export function startCalmLoop(sound, { player = clipPlayer, allowTone = false, onStart, onError, onStop }) {
  let live = true;
  let handle;
  const isActive = () => live && (!AppState.currentState || AppState.currentState === 'active');
  const background = AppState.addEventListener('change', (state) => {
    if (state !== 'active') stop();
  });

  function stop() {
    if (!live) return;
    live = false;
    background?.remove();
    handle?.stop();
    onStop?.();
  }

  async function start() {
    if (!isActive()) return stop();
    let fallback = false;
    try {
      handle = await player.play(natureAudio[sound.icon], { loop: true, volume: 0.16, isActive });
    } catch (error) {
      if (!isActive()) return stop();
      if (!allowTone) throw error;
      fallback = true;
      handle = await player.play(softTone, { loop: true, volume: 0.025, isActive });
    }
    // Stop may have run while a native decoder was resolving its promise.
    if (!live) return handle.stop();
    if (!isActive()) return stop();
    onStart(fallback);
  }

  start().catch(() => {
    if (isActive()) onError();
    stop();
  });
  return stop;
}
