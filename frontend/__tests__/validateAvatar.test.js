import { containsBlockedWord } from '../src/modules/m02_avatar/blockedWords';
import { validateAvatar } from '../src/modules/m02_avatar/validateAvatar';
import { AVATAR } from '../src/utils/constants';

const ok = (name, background = 'sky') => validateAvatar({ name, background });
const err = (name, background = 'sky', lang = 'en') => validateAvatar({ name, background }, lang);

describe('validateAvatar (UC-6, BR-9)', () => {
  test('limits come from constants', () => {
    expect(AVATAR).toMatchObject({ NAME_MIN: 2, NAME_MAX: 20, BACKGROUNDS: ['none', 'sky', 'peach', 'mint'] });
  });

  test.each([[1, false], [2, true], [20, true], [21, false]])('name of %i characters ok=%s', (n, expected) => {
    expect(ok('a'.repeat(n)).ok).toBe(expected);
  });

  test('trims the name before counting and saving', () => {
    expect(ok('  Sunny  ')).toEqual({ ok: true, value: { name: 'Sunny', background: 'sky' } });
    expect(ok(` ${'a'.repeat(20)} `).ok).toBe(true);
    expect(ok(' a ').ok).toBe(false);
  });

  test('an empty name keeps the default (null)', () => {
    expect(ok('   ').value).toEqual({ name: null, background: 'sky' });
    expect(validateAvatar({ background: 'mint' }).value.name).toBeNull();
  });

  test('allows English and Urdu letters and spaces', () => {
    expect(ok('Dr Sunny').ok).toBe(true);
    expect(ok('ڈاکٹر صاحب').ok).toBe(true);
    expect(ok('ننھا').value.name).toBe('ننھا');
  });

  test('rejects digits and symbols in both scripts', () => {
    ['Doc7', 'Doc!', 'Dr. Who', 'a_b', 'ڈاکٹر۱', 'ڈاکٹر٣', 'ڈاکٹر،', 'Doc😀'].forEach((n) => expect(ok(n).ok).toBe(false));
  });

  test('blocks rude words, any case, long ones inside longer words, across spaces', () => {
    ['stupid', 'STUPID', 'Stupidhead', 'Mr Idiot', 'Dumb', 'i d i o t'].forEach((n) => expect(ok(n)).toMatchObject({ ok: false, errors: { name: expect.any(String) } }));
    ['بیوقوف', 'بیوقوف ڈاکٹر', 'ڈاکٹر بدتمیز'].forEach((n) => expect(ok(n).ok).toBe(false));
  });

  test('short rude words are blocked only as whole words', () => {
    expect(containsBlockedWord('Dumbo')).toBe(false);
    expect(containsBlockedWord('Mr Killer')).toBe(true);
    expect(containsBlockedWord('Sexy')).toBe(true);
    expect(containsBlockedWord('s e x')).toBe(true);
  });

  test.each(['Adam Noor', 'Adam Nawaz', 'Hatem', 'Usama Hatem', 'Shital', 'Ashita', 'Killian', 'Sexton', 'Essex', 'Moroni'])('real name %s is allowed', (n) => {
    expect(ok(n).ok).toBe(true);
  });

  test('Arabic-keyboard letters and tatweel do not hide a blocked Urdu word', () => {
    expect(containsBlockedWord('كمينہ')).toBe(true); // Arabic kaf and yeh, Urdu spelling is کمینہ
    expect(containsBlockedWord('بيوقوف')).toBe(true); // Arabic yeh
    expect(containsBlockedWord('احمـق')).toBe(true); // tatweel inside
    expect(ok('احمـق').ok).toBe(false);
  });

  test('name of only marks or tatweel is rejected', () => {
    expect(ok('ـــ').ok).toBe(false);
    expect(ok('\u064E\u064E\u064E').ok).toBe(false);
    expect(ok('عـ').ok).toBe(false);
    expect(ok('ــعلی').ok).toBe(true);
  });

  test('inner spaces are collapsed in the saved name', () => {
    expect(ok('Dr    Sunny').value.name).toBe('Dr Sunny');
  });

  test('a name must be in one script', () => {
    const r = ok('Ali علی');
    expect(r).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
    expect(r.errors.name).toMatch(/not both/);
    expect(err('Ali علی', 'sky', 'ur').errors.name).toMatch(/دونوں/);
  });

  test('does not block harmless names', () => {
    ['Hello', 'Sunny', 'Class', 'Doctor', 'کتاب'].forEach((n) => expect(ok(n).ok).toBe(true));
  });

  test('containsBlockedWord ignores Urdu marks', () => {
    expect(containsBlockedWord('احمَق')).toBe(true);
    expect(containsBlockedWord(undefined)).toBe(false);
  });

  test('background must be one of the four options', () => {
    AVATAR.BACKGROUNDS.forEach((b) => expect(ok('Sunny', b).ok).toBe(true));
    ['red', 'primary', '', undefined, null, 3].forEach((b) => expect(validateAvatar({ name: 'Sunny', background: b })).toMatchObject({ ok: false, errors: { background: expect.any(String) } }));
  });

  test('reports every invalid field at once', () => {
    expect(Object.keys(err('x', 'red').errors).sort()).toEqual(['background', 'name']);
  });

  test('messages follow the parent language and are positive', () => {
    expect(err('x').errors.name).toMatch(/2 to 20/);
    expect(err('x', 'sky', 'ur').errors.name).toMatch(/[؀-ۿ]/);
    expect(err('x', 'sky', 'ur').errors.name).not.toMatch(/[A-Za-z]/);
    expect(err('stupid').errors.name).not.toMatch(/stupid|bad|wrong|invalid/i);
    expect(err('x', 'sky', 'fr').errors.name).toBe(err('x').errors.name);
  });

  test('a non-string name is rejected', () => {
    expect(validateAvatar({ name: 5, background: 'sky' }).ok).toBe(false);
  });
});
