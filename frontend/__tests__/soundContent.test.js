import { SOUND_IMITATION, soundIdsForAge, soundItem, soundItemIds } from '../src/modules/m03_games/soundContent';
import { objectItem } from '../src/modules/m03_games/objectNamingContent';
import { hintText } from '../src/modules/m03_games/itemShape';
import { LEVELS } from '../src/utils/constants';

const { items } = SOUND_IMITATION;

describe('Sound imitation content (UC-13, BR-10, BR-16)', () => {
  test('ids are unique and every level has a full round of items', () => {
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    LEVELS.forEach((level) => expect(soundItemIds(level).length).toBeGreaterThanOrEqual(6));
  });

  test.each(items.map((i) => [i.id, i]))('%s has icon, both languages and clues', (_id, item) => {
    expect(item.icon).toBeTruthy();
    ['en', 'ur'].forEach((lang) => {
      const { word, accepted, clue } = item[lang];
      expect(word.trim()).not.toBe('');
      expect(clue.trim()).not.toBe('');
      expect(accepted).toContain(word);
    });
  });

  test.each(['en', 'ur'])('no %s accepted string belongs to two items (BR-16)', (lang) => {
    const all = items.flatMap((i) => i[lang].accepted.map((a) => a.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
  });

  test('soundItemIds(level) returns only that level', () => {
    LEVELS.forEach((level) => soundItemIds(level).forEach((id) => expect(soundItem(id).level).toBe(level)));
    expect(soundItemIds()).toEqual(soundItemIds(1));
  });

  test('p sounds wait until age 4; every other sound is there at 3', () => {
    const at = (level, age) => soundIdsForAge(soundItemIds(level), age);
    expect(at(1, 3)).toEqual(['aa', 'ee', 'oo', 'ma', 'ba']);
    expect(at(2, 3)).toEqual(['ba-ba', 'ma-ma', 'ta-ta', 'da-da', 'na-na']);
    expect(at(3, 3)).toEqual(soundItemIds(3));
    [4, 5, 6, 7, undefined].forEach((age) => LEVELS.forEach((l) => expect(at(l, age)).toEqual(soundItemIds(l))));
  });

  test.each(['en', 'ur'])('%s hints progress from a cue to modelling the target', (lang) => {
    for (const item of items) {
      const hints = [1, 2, 3].map((level) => hintText(item, lang, level));
      expect(new Set(hints).size).toBe(3);
      expect(hints[0]).toBe(item[lang].clue);
      if (item.level < 3) expect(hints[1]).toBe(item[lang].startCue);
      expect(hints[2]).toContain(item[lang].word);
    }
  });

  test('a repeated sound gets one syllable before the full pair', () => {
    const item = soundItem('ba-ba');
    expect(hintText(item, 'en', 2)).toContain('“ba”');
    expect(hintText(item, 'ur', 2)).toContain('با');
    expect(hintText(item, 'ur', 2)).not.toContain('بابا');
  });

  test('level 3 words keep their object word', () => {
    expect(soundItem('word_ball').en.word).toBe('ball');
  });

  test('level 3 words come from the object content, not a copy', () => {
    soundItemIds(3).forEach((id) => {
      const o = objectItem(id.replace(/^word_/, ''));
      const item = soundItem(id);
      expect(o).toBeTruthy();
      expect(item.icon).toBe(o.icon);
      expect(item.en.accepted).toEqual([o.en.word]);
      expect(item.ur.accepted).toEqual(o.ur.accepted); // e.g. بال for ball
    });
  });

  test.each(['en', 'ur'])('%s clues are positive and never medical', (lang) => {
    const bad = /\b(no|not|don't|wrong|bad|therapy|disorder|diagnos\w*)\b|نہیں|غلط|بیماری|علاج/i;
    items.forEach((i) => expect(i[lang].clue).not.toMatch(bad));
  });
});
