import { useEffect, useState } from 'react';
import { startCalmLoop } from '../calmPlayback';

const PREVIEW_MS = 8000;

// A preview is explicitly requested, bounded and independent of the draft.
// Stop a pending decode too, so an older selection cannot start later.
export default function useSoundPreview(active, player) {
  const [request, setRequest] = useState(null);
  const [playing, setPlaying] = useState(null);
  const [failed, setFailed] = useState(null);

  useEffect(() => {
    if (!active) {
      setRequest(null);
      return undefined;
    }
    if (!request) return undefined;
    let timer;
    let live = true;
    const end = () => {
      if (live) setRequest((current) => current === request ? null : current);
    };
    const stop = startCalmLoop(request.sound, {
      player,
      onStart() {
        setPlaying(request);
        timer = setTimeout(end, PREVIEW_MS);
      },
      onError: () => setFailed(request.sound),
      onStop: end,
    });
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [active, request, player]);

  function toggle(sound) {
    if (!active) return;
    setFailed(null);
    setRequest((current) => current?.sound === sound ? null : { sound });
  }
  function stop() {
    setRequest(null);
    setFailed(null);
  }

  return { toggle, stop, failed, sound: request?.sound, loading: !!request && playing !== request };
}
