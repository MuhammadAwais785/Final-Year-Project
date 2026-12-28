import { doctorFeedback } from '../m02_avatar/doctorFeedback';
import { heardView } from './clarity';
import { hintLine, hintText } from './itemShape';
import { applyResult } from './round';
import { needsRetry } from '../../../../backend/src/shared/speechScoring';

// The round owns eligibility and rewards. Only the current turn's view holds
// the spoken line, gesture and transcript. None of those go into the session.
export function resolveSpeechTurn({ round, result, at, item, language, text, childName }) {
  const clue = (level) => hintText(item, language, level);
  const { state, feedback } = applyResult(round, result, at, {
    hasHint: (level) => Boolean(clue(level)),
  });
  const last = state.results[state.results.length - 1];
  if (feedback === 'correct') {
    // Name the child on the first success, without repeating their name on every card.
    const first = !round.results.some((r) => r.stars > 0);
    const praise = doctorFeedback('correct', language, first ? childName : null);
    return {
      state, phase: 'correct',
      view: { ...praise, gesture: 'highFive', earned: last.stars, heard: heardView(result) },
    };
  }
  if (feedback === 'moving_on') {
    const supported = last.outcome === 'completed_with_support';
    const message = supported ? text.fullSupport(item[language].word) : text.movingOn;
    return { state, phase: 'moving_on', view: { message, gesture: 'encourage' } };
  }

  const hint = feedback === 'hint' ? hintLine(clue(state.hintLevel), result.status, text) : null;
  const unclear = feedback === 'unclear';
  const close = result.status === 'partial';
  const firstRetry = feedback === 'try_again' &&
    !round.attemptLog.some((a) => !a.outcome && !a.shownHintLevel && needsRetry(a.status));
  const line = hint || unclear || close
    ? { message: hint ?? (close ? text.close : text.unclear) }
    : doctorFeedback('retry', language, firstRetry ? childName : null);
  return {
    state, phase: 'retry',
    view: {
      ...line,
      gesture: hint ? 'point' : 'encourage', hint: Boolean(hint),
      unclear, heard: heardView(result),
    },
  };
}
