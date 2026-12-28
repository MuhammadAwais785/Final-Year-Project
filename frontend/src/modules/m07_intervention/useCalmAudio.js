import { useEffect, useRef, useState } from 'react';
import { startCalmLoop } from './calmPlayback';
import useSavedSound from './settings/useSavedSound';

// Count actual foreground playback across sound changes. A parent preview
// never passes through the child's clock or creates a break event.
const MIN_PLAY_MS = 10000;

export default function useCalmAudio(childId, active, player) {
  const { sound: preferred } = useSavedSound(childId);
  const [choice, setChoice] = useState(null);
  const [muted, setMuted] = useState(false);
  const [status, setStatus] = useState('idle');
  const clock = useRef({ elapsed: 0, since: null, lastSound: null });
  const sound = choice ?? preferred;
  const enabled = active && !muted;

  useEffect(() => {
    if (!enabled || !sound) {
      setStatus('idle');
      return undefined;
    }
    const time = clock.current;
    setStatus('loading');
    return startCalmLoop(sound, {
      player, allowTone: true,
      onStart(fallback) {
        time.since = Date.now();
        time.lastSound = fallback ? null : sound.id;
        setStatus(fallback ? 'fallback' : 'playing');
      },
      onError: () => setStatus('unavailable'),
      onStop() {
        if (time.since != null) time.elapsed += Math.max(0, Date.now() - time.since);
        time.since = null;
      },
    });
  }, [enabled, player, sound]);

  function outcome() {
    const { elapsed, since, lastSound } = clock.current;
    const played = elapsed + (since == null ? 0 : Math.max(0, Date.now() - since));
    const media = played >= MIN_PLAY_MS ? 'completed' : played > 0 ? 'partial' : 'skipped';
    return { media, ...(lastSound ? { sound: lastSound } : {}) };
  }
  function choose(next) {
    setChoice(next);
    setMuted(false);
  }
  return { sound, chosen: !!choice, muted, status, choose, toggle: () => setMuted((value) => !value), outcome };
}
