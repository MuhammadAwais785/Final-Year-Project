import { heardView } from './clarity';
import { hintLine, hintText } from './itemShape';
import { applyResult } from './round';

// The round owns eligibility and rewards. Only the current turn's view holds
// the spoken line, gesture and transcript. None of those go into the session.
export function resolveSpeechTurn({ round, result, at, item, language, text }) {
  const clue = (level) => hintText(item, language, level);
  const { state, feedback } = applyResult(round, result, at, {
    hasHint: (level) => Boolean(clue(level)),
  });
  const last = state.results[state.results.length - 1];
  if (feedback === 'correct') {
    return {
      state, phase: 'correct',
      view: { message: text.correct, gesture: 'highFive', earned: last.stars, heard: heardView(result) },
    };
  }
  if (feedback === 'moving_on') {
    const supported = last.outcome === 'completed_with_support';
    const message = supported ? text.fullSupport(item[language].word) : text.movingOn;
    return { state, phase: 'moving_on', view: { message, gesture: 'encourage' } };
  }

  const hint = feedback === 'hint' ? hintLine(clue(state.hintLevel), result.status, text) : null;
  const unclear = feedback === 'unclear';
  return {
    state, phase: 'retry',
    view: {
      message: hint ?? (unclear ? text.unclear : text.tryAgain),
      gesture: hint ? 'point' : 'encourage', hint: Boolean(hint),
      unclear, heard: heardView(result),
    },
  };
}
