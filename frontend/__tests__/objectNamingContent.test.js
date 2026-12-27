import { hintText } from '../src/modules/m03_games/itemShape';
import {
  OBJECT_NAMING,
  objectItem,
  objectItemIds,
} from '../src/modules/m03_games/objectNamingContent';

const { items } = OBJECT_NAMING;

describe('Object naming content (UC-11, BR-10)', () => {
  test('all three levels have unique IDs and the original first round pool is preserved', () => {
    expect(items).toHaveLength(57);
    expect(objectItemIds()).toEqual([
      'apple', 'banana', 'mango', 'ball', 'cat', 'dog', 'fish', 'duck',
      'bird', 'car', 'book', 'milk', 'egg', 'sun', 'tree', 'house',
    ]);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(objectItemIds(4)).toEqual([]);
  });

  test.each(items.map((i) => [i.id, i]))('%s has both languages, accepted words and a clue', (_id, item) => {
    expect(item.icon).toBeTruthy();
    ['en', 'ur'].forEach((lang) => {
      const { word, accepted, clue } = item[lang];
      expect(word.trim()).not.toBe('');
      expect(clue.trim()).not.toBe('');
      expect(accepted).toContain(word);
    });
  });

  test('Urdu text uses Urdu letters, not Arabic forms', () => {
    items.forEach((i) => {
      const text = [...i.ur.accepted, i.ur.clue].join('');
      expect(text).not.toMatch(/[يك]/);
    });
  });

  test('hintText works for every level in both languages', () => {
    const cat = objectItem('cat');
    expect(hintText(cat, 'en', 0)).toBeNull();
    expect(hintText(cat, 'ur', 0)).toBeNull();
    expect(hintText(cat, 'en', 1)).toBe('It says meow.');
    expect(hintText(cat, 'ur', 1)).toBe(cat.ur.clue);
    expect(hintText(cat, 'en', 2)).toBe('It starts with "c".');
    expect(hintText(objectItem('apple'), 'ur', 2)).toBe('یہ "س" سے شروع ہوتا ہے۔');
    expect(hintText(objectItem('apple'), 'en', 3)).toBe('Say it with me: apple');
    expect(hintText(objectItem('apple'), 'ur', 4)).toBe('میرے ساتھ بولیں: سیب');
  });

  test('accepted variants remain a plain list of words', () => {
    expect(objectItem('cat').en.accepted).toEqual(['cat', 'kitty', 'kitten']);
    expect(Object.keys(objectItem('cat').en.accepted)).toEqual(['0', '1', '2']);
  });

  test.each([
    [1, ['goat', 'peach', 'key']],
    [2, ['zebra', 'pumpkin', 'ladder']],
    [3, ['rhinoceros', 'cauliflower', 'microscope']],
  ])('level %i keeps all three topics available before the age-five additions', (level, additions) => {
    const core = objectItemIds(level, 3);
    expect(core).toHaveLength(16);
    expect(objectItemIds(level, 4)).toEqual(core);
    expect(objectItemIds(level)).toEqual(core);
    expect(objectItemIds(level, 99)).toEqual(core);
    expect(new Set(objectItemIds(level, 5))).toEqual(new Set([...core, ...additions]));
    expect(objectItemIds(level, 7)).toEqual(objectItemIds(level, 5));
    for (const id of objectItemIds(level, 7)) expect(objectItem(id).level).toBe(level);
    const topics = core.map((id) => objectItem(id).skill);
    expect(topics.filter((value) => value === 'naming_objects')).toHaveLength(6);
    expect(topics.filter((value) => value === 'naming_food')).toHaveLength(5);
    expect(topics.filter((value) => value === 'naming_animals')).toHaveLength(5);
  });

  test('accepted words are unique, trimmed and in the right script', () => {
    items.forEach((i) => {
      ['en', 'ur'].forEach((lang) => {
        const list = [...i[lang].accepted];
        expect(new Set(list).size).toBe(list.length);
        list.forEach((a) => expect(a).toBe(a.trim()));
      });
      i.en.accepted.forEach((a) => expect(a).toMatch(/^[a-z ]+$/));
      i.ur.accepted.forEach((a) => expect(a).toMatch(/^[\u0600-\u06FF ]+$/));
    });
  });

  test('no accepted word belongs to two different objects', () => {
    ['en', 'ur'].forEach((lang) => {
      const all = items.flatMap((i) => [...i[lang].accepted]);
      expect(new Set(all).size).toBe(all.length);
    });
  });

  test('Urdu uses heh goal (ہ), never Arabic heh (ه)', () => {
    items.forEach((i) => {
      expect([...i.ur.accepted, i.ur.clue].join('')).not.toMatch(/\u0647/);
    });
  });

  test('first-sound hint keeps a precomposed Urdu first letter (آ)', () => {
    expect(hintText(objectItem('mango'), 'ur', 2)).toBe('یہ "آ" سے شروع ہوتا ہے۔');
    expect(hintText(objectItem('egg'), 'en', 2)).toBe('It starts with "e".');
  });

  test('every hint level is a non-empty string for every item', () => {
    items.forEach((i) => {
      ['en', 'ur'].forEach((lang) => {
        [1, 2, 3].forEach((lvl) => {
          const h = hintText(i, lang, lvl);
          expect(typeof h).toBe('string');
          expect(h.length).toBeGreaterThan(0);
        });
      });
    });
  });

  test('unknown id returns undefined', () => {
    expect(objectItem('nope')).toBeUndefined();
  });
});
