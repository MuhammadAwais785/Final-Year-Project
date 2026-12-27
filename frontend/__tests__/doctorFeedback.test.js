import { objectItem } from '../src/modules/m03_games/objectNamingContent';
import { NAMING_TEXT } from '../src/modules/m03_games/objectNamingText';
import { createRound, currentPromptId } from '../src/modules/m03_games/round';
import { resolveSpeechTurn } from '../src/modules/m03_games/speechTurn';

test.each([
  ['en', 'Ali', "Ali, let's try again!", 'Great job, Ali!'],
  ['ur', 'علی', 'علی، آئیں دوبارہ کوشش کریں۔', 'شاباش، علی!'],
])('%s uses the name once per kind of feedback and keeps it out of the round', (language, childName, retry, praise) => {
  let round = createRound(['apple', 'banana']);
  const turn = (status) => {
    const { state, view } = resolveSpeechTurn({
      round, result: { status }, at: round.attemptLog.length, item: objectItem(currentPromptId(round)),
      language, text: NAMING_TEXT[language], childName,
    });
    round = state;
    return view;
  };

  expect(turn('unclear').message).not.toContain(childName);
  expect(turn('incorrect')).toMatchObject({ message: retry, personalized: true });
  expect(turn('recognized')).toMatchObject({ message: praise, personalized: true });
  expect(turn('no_response').message).not.toContain(childName);
  expect(turn('recognized').message).not.toContain(childName);
  expect(JSON.stringify(round)).not.toContain(childName);
});
