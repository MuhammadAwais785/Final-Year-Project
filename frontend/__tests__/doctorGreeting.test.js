import { doctorGreeting, greetingPeriod } from '../src/modules/m02_avatar/doctorGreeting';

describe('Doctor greetings (FR-4)', () => {
  test.each([
    [0, 0, 'evening'], [4, 59, 'evening'], [5, 0, 'morning'], [11, 59, 'morning'],
    [12, 0, 'afternoon'], [16, 59, 'afternoon'], [17, 0, 'evening'], [23, 59, 'evening'],
  ])('local hour %i and minute %i use %s', (hour, minute, expected) => {
    expect(greetingPeriod(new Date(2026, 11, 27, hour, minute).getTime())).toBe(expected);
  });

  test('uses the full profile name and omits the comma for an empty name', () => {
    expect(doctorGreeting('morning', 'ur', '  علی رضا  ')).toBe('صبح بخیر، علی رضا! آئیں کھیلیں!');
    expect(doctorGreeting('morning', 'ur', '   ')).toBe('صبح بخیر! آئیں کھیلیں!');
    expect(doctorGreeting('afternoon', 'en', ' Ali Raza ')).toBe("Good afternoon, Ali Raza! Let's play!");
  });
});
