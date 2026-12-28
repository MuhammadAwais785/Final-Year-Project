/* eslint-env node */
// Every fixed Urdu line the Doctor speaks (FR-5), read from the app's own text modules so nothing is copied by hand.
// Lines that contain a runtime value (the child's name) cannot be pre-made: they are listed separately and stay with TTS.
const root = '../src/modules';
const load = (path) => require(`${root}/${path}`);

function collectUrduLines() {
  const { GAME } = require('../src/utils/constants');
  const { GAME_TEXT } = load('m03_games/gameText');
  const { NAMING_TEXT } = load('m03_games/objectNamingText');
  const { COLOUR_TEXT } = load('m03_games/colourText');
  const { SOUND_TEXT } = load('m03_games/soundText');
  const { OBJECT_NAMING } = load('m03_games/objectNamingContent');
  const { COLOUR_MATCHING } = load('m03_games/colourContent');
  const { SOUND_IMITATION } = load('m03_games/soundContent');
  const { hintLine, hintText } = load('m03_games/itemShape');
  const { PRAISE } = load('m03_games/rewardText');
  const { BREAK_TEXT } = load('m07_intervention/calmingBreakText');
  const { doctorGreeting, GREETING_PERIODS } = load('m02_avatar/doctorGreeting');
  const { doctorFeedback } = load('m02_avatar/doctorFeedback');
  const { REST } = load('m03_games/homeText');

  const lines = new Set();
  const add = (text) => { if (typeof text === 'string' && text.trim()) lines.add(text); };

  // Feedback spoken after each try (SpeechGameScreen).
  ['unclear', 'close', 'movingOn', 'effort'].forEach((key) => add(GAME_TEXT.ur[key]));
  ['correct', 'retry'].forEach((kind) => add(doctorFeedback(kind, 'ur').message));
  [NAMING_TEXT, COLOUR_TEXT, SOUND_TEXT].forEach((t) => add(t.ur.ask));

  // Include each hint and the final supported answer (BR-13, UC-15).
  [[OBJECT_NAMING, NAMING_TEXT], [COLOUR_MATCHING, COLOUR_TEXT], [SOUND_IMITATION, SOUND_TEXT]].forEach(([content, text]) => {
    content.items.forEach((item) => {
      add(text.ur.fullSupport(item.ur.word));
      for (let level = 1; level <= GAME.MAX_HINT_LEVEL; level++) {
        const hint = hintText(item, 'ur', level);
        add(hintLine(hint, 'no_response', text.ur));
        add(hintLine(hint, 'incorrect', text.ur));
      }
    });
  });
  SOUND_IMITATION.items.forEach((item) => add(`${SOUND_TEXT.ur.ask} ${item.ur.word}`));

  PRAISE.ur.forEach(add);
  ['start', 'ready', 'breatheIn', 'breatheOut', 'soundsDoctor'].forEach((key) => add(BREAK_TEXT.ur[key]));
  GREETING_PERIODS.forEach((period) => add(doctorGreeting(period, 'ur')));
  add(REST.ur);

  // Runtime values (the name): spoken by TTS.
  const leftToTts = GREETING_PERIODS.map((period) => doctorGreeting(period, 'ur', '{name}'));
  return { lines: [...lines], leftToTts };
}

module.exports = { collectUrduLines };
