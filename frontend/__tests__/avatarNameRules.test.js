import { validateAvatar } from '../src/modules/m02_avatar/validateAvatar';

const ok = (name) => validateAvatar({ name, background: 'sky' }).ok;

describe('Doctor name rules, extra cases (UC-6, BR-9)', () => {
  test.each(['Ali', 'Sara', 'Hamza', 'Ayesha', 'Zainab', 'Sam', 'Grace', 'Scott', 'Dick van', 'Cassandra'])('English name %s is allowed', (n) => {
    expect(ok(n)).toBe(true);
  });

  test.each(['علی', 'حمزہ', 'عائشہ', 'زینب', 'فاطمہ', 'ے ی ہ ں ھ', 'ٹڈڑ گچ'])('Urdu name %s is allowed', (n) => {
    expect(ok(n)).toBe(true);
  });

  test('Arabic-Indic and Urdu digits, emoji and the Urdu full stop are rejected', () => {
    ['علی٣', 'علی۳', 'Ali 😀', '😀😀', 'علی۔'].forEach((n) => expect(ok(n)).toBe(false));
  });

  test('length counts characters after trimming', () => {
    expect(ok('  Al  ')).toBe(true);
    expect(ok('ع')).toBe(false);
    expect(ok('ع'.repeat(20))).toBe(true);
    expect(ok('ع'.repeat(21))).toBe(false);
  });
});
