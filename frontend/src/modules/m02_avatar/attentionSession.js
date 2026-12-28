import { POSES } from './doctorMotion';

// One camera subscription owns its temporary gestures and voice. The controller
// outlives rotations and remembers whether this child already received a wave.
export function createAttentionSession({ controller, childId, line, personalized, getGame, setGesture, setInviting }) {
  let closed = false;
  let utterance = null;
  let timer;
  const receptive = () => !closed && getGame().childId === childId && getGame().receptive;

  function clearPresentation() {
    clearTimeout(timer);
    if (utterance) {
      const { voice } = utterance;
      utterance = null;
      voice.stop();
    }
    if (!closed) {
      setInviting(false);
      setGesture(null);
    }
  }

  function showGesture(pose) {
    setGesture(pose);
    timer = setTimeout(() => {
      if (!receptive()) return;
      if (pose === 'attention') showGesture('point');
      else setGesture(null);
    }, POSES[pose].ms);
  }

  function speakIfSafe(game) {
    const { voice } = game;
    if (!game.canSpeak() || voice.speaking || !voice.inFront) return;
    // Delayed frames must not shorten the interval between actual requests.
    if (!controller.takeInvitation(global.performance.now())) return;
    const token = { voice };
    utterance = token;
    setInviting(true);
    voice.say(line, {
      soft: true, personalized,
      isActive: () => receptive() && utterance === token && getGame().canSpeak(),
    }).finally(() => {
      if (closed || utterance !== token) return;
      utterance = null;
      setInviting(false);
    });
  }

  function onSample(yaw, at) {
    const game = getGame();
    if (closed || game.childId !== childId) return;
    const action = controller.observe(yaw, at, {
      receptive: game.receptive,
      pauseAllowed: game.receptive && game.canPause() && !game.voice.speaking,
    });
    if (!game.receptive) return;
    if (action === 'unknown') return clearPresentation();
    if (action === 'return') {
      clearPresentation();
      showGesture('nod');
      return;
    }
    if (action === 'pause') {
      clearPresentation();
      game.onPause();
      return action;
    }
    if (action === 'wave') {
      clearPresentation();
      game.onCue?.();
      showGesture('attention');
    }
    if (action === 'wave' || action === 'away') speakIfSafe(game);
    return action;
  }

  function interrupt() {
    if (closed) return;
    controller.interrupt();
    clearPresentation();
  }

  function dismiss() {
    if (closed) return;
    controller.cancelInvitation();
    clearPresentation();
  }

  function close() {
    if (closed) return;
    closed = true;
    controller.interrupt();
    clearPresentation();
  }

  return { onSample, interrupt, dismiss, close };
}
