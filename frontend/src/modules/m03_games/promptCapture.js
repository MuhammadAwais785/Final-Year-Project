import { AppState } from 'react-native';
import { GAME } from '../../utils/constants';
import { cancelListening, listenForPrompt } from './playPrompt';

// Own one prompt, from reference playback to the end of transcription.
// Interruption leaves the same card ready for a deliberate retry. No stale
// result, background transition or engine failure should cost an attempt.
export function startPromptCapture({
  recognizer, item, language, childId, level, line, say, stop, inFront,
  isCurrent, onStage, onAnswer, onInterrupt,
}) {
  let active = true;
  const live = () => active && isCurrent();
  const interrupt = () => {
    if (!live()) return;
    active = false;
    cancelListening(recognizer);
    onInterrupt();
  };

  if (!inFront || (AppState.currentState && AppState.currentState !== 'active')) {
    interrupt();
    return undefined;
  }
  const background = AppState.addEventListener('change', (state) => {
    if (state !== 'active') interrupt();
  });

  const capture = async () => {
    if (line) await say(line.text, { reference: line.reference, slow: line.slow, isActive: live });
    if (!live()) return null;
    await stop();
    if (!live()) return null;
    return listenForPrompt(recognizer, item, language, GAME.LISTEN_MS, {
      childId, level, onPhase: (stage) => { if (live()) onStage(stage); },
    });
  };
  capture().then((result) => {
    if (live() && result) onAnswer(result);
  }, interrupt);
  return () => {
    active = false;
    background?.remove();
  };
}
