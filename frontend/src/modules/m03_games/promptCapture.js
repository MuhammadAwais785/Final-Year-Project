import { AppState } from 'react-native';
import { GAME } from '../../utils/constants';
import { cancelListening, listenForPrompt } from './playPrompt';

// Own one prompt, from reference playback to the end of transcription.
// Interruption leaves the same card ready for a deliberate retry. No stale
// result, background transition or engine failure should cost an attempt.
export function startPromptCapture({
  recognizer, item, language, childId, level, policy, line, say, stop, inFront,
  listenMs = GAME.LISTEN_MS,
  isCurrent, onStage, onAnswer, onInterrupt, onFailure, onSpeechEnd,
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
    return listenForPrompt(recognizer, item, language, listenMs, {
      childId, level, policy, onSpeechEnd, onPhase: (stage) => { if (live()) onStage(stage); },
    });
  };
  const fail = (reason) => {
    if (!live()) return;
    active = false;
    cancelListening(recognizer);
    onFailure(reason);
  };
  capture().then((result) => {
    if (!live() || !result) return;
    if (result.error) return fail(result.error);
    onAnswer(result);
  }, () => fail('engine'));
  return () => {
    active = false;
    background?.remove();
  };
}
