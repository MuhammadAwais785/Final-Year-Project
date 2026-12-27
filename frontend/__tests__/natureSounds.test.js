import { natureAudio } from '../src/modules/m03_games/natureAudio';
import { evaluateNatureAnswer } from '../src/modules/m03_games/natureAnswer';
import { soundItem, soundItemIds } from '../src/modules/m03_games/soundContent';
import { screeningReview } from '../src/modules/m03_games/practiceFocus';
import { soundPractice } from '../src/modules/m09_dashboard/soundPractice';

function score(id, heard, language = 'en', status = 'recognized') {
  return evaluateNatureAnswer({ status, heard }, soundItem(id), language);
}

test.each([1, 2, 3])('level %i has six local references and accepts the complete model', (level) => {
  const ids = soundItemIds(level, 'nature');
  expect(ids).toHaveLength(6);
  expect(new Set(ids.map((id) => natureAudio[soundItem(id).icon])).size).toBe(6);
  for (const id of ids) {
    const item = soundItem(id);
    expect(natureAudio[item.icon]).toBeDefined();
    for (const language of ['en', 'ur']) {
      const { accepted, roman = [] } = item[language];
      for (const phrase of [...accepted, ...roman]) {
        expect(score(id, phrase, language, 'incorrect')).toMatchObject({ score: 100, status: 'recognized' });
      }
    }
  }
});

test('one call, a pair and a name followed by a call are separate tasks', () => {
  expect(score('nature_cat_1', 'meow meow').status).toBe('incorrect');
  expect(score('nature_cat_2', 'meow').status).toBe('incorrect');
  expect(score('nature_cat_2', 'meowmeow').status).toBe('recognized');
  expect(score('nature_duck_2', 'quack-QUACK!').status).toBe('recognized');
  expect(score('nature_duck_2', 'quack woof').status).toBe('incorrect');
  expect(score('nature_cat_3', 'cat').status).toBe('incorrect');
  expect(score('nature_cat_3', 'meow cat').status).toBe('incorrect');
  expect(score('nature_cat_3', 'بلی میاؤں۔', 'ur').status).toBe('recognized');
  expect(score('nature_cat_3', 'میاؤں بلی', 'ur').status).toBe('incorrect');
});

test('energy alone, unclear speech and silence never earn a match', () => {
  expect(score('nature_dog_1', null).status).toBe('inconclusive');
  expect(score('nature_dog_1', '...', 'en').status).toBe('inconclusive');
  expect(score('nature_dog_1', 'woof', 'en', 'inconclusive').status).toBe('inconclusive');
  expect(score('nature_dog_1', null, 'en', 'no_response').status).toBe('no_response');
});

const sessions = ['a', 'b', 'c', 'd'].map((clientId, i) => ({
  clientId, activity: 'sound_imitation', practiced: 6, endedAt: 100 + i,
}));
const miss = (sessionClientId) => ({ sessionClientId, promptId: 'nature_dog_1', status: 'incorrect', score: 0 });

test('only completed, scored rounds count, and any match in a round resolves it', () => {
  const attempts = ['a', 'b', 'c', 'c'].map(miss);
  expect(soundPractice(sessions, attempts, 100)[0]).toMatchObject({ total: 3, matched: 0, flagged: true });
  expect(soundPractice(sessions, attempts, 101)[0].flagged).toBe(false);
  const partial = sessions.map((s) => ({ ...s, partial: s.clientId === 'a' }));
  expect(soundPractice(partial, attempts, 100)[0].flagged).toBe(false);
  const matched = { ...miss('c'), status: 'recognized', score: 100 };
  expect(soundPractice(sessions, [...attempts, matched], 100)[0]).toMatchObject({ total: 3, matched: 1, flagged: false });
  expect(soundPractice(sessions, [...attempts, { ...matched, score: null }], 100)[0].total).toBe(2);
  expect(soundPractice(sessions, ['inconclusive', 'no_response'].map((status) => ({ ...miss('c'), status })), 100)).toEqual([]);
});

test('a nature round leaves baseline phoneme practice available', () => {
  const map = { date: new Date(0), practiceSounds: ['ma'] };
  expect(screeningReview(map, [sessions[0]], [miss('a')]).sound_imitation).toEqual(['ma']);
  expect(screeningReview(map, [sessions[0]], [{ ...miss('a'), promptId: 'ma' }]).sound_imitation).toBeUndefined();
});
