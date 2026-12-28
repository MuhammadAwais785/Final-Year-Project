import { compileReport, defaultSections, prepareReport } from '../src/modules/m10_reports/reportData';
import { reportPages } from '../src/modules/m10_reports/reportPages';

const child = { _id: 'one-private-id', name: 'علی', age: 5 };
const now = Date.UTC(2026, 11, 28, 12);
const session = {
  clientId: 'local-round', childId: child._id, activity: 'object_naming', practiceLanguage: 'ur',
  practiced: 2, correct: 1, stars: 2, startedAt: now - 62000, endedAt: now - 2000, level: 1,
};
const records = {
  childId: child._id, sessions: [session], attempts: [
    { sessionClientId: session.clientId, at: now - 4500, promptId: 'apple', score: 0, status: 'incorrect' },
    { sessionClientId: session.clientId, at: now - 4000, promptId: 'apple', score: 95, status: 'recognized', hintLevel: 0 },
    { sessionClientId: session.clientId, at: now - 3000, promptId: 'ball', score: null, status: 'recognized' },
  ],
};
const options = { child, language: 'ur', sections: defaultSections };

test('a retry counts once, unmeasured answers stay separate, other children and raw identifiers stay out', () => {
  const source = prepareReport({ ...records, sessions: [session, { ...session, childId: 'other' },
    { ...session, practiced: -1 }], reportArchive: [session] }, child, 30, now);
  const report = compileReport(source, options);
  expect(report.skipped).toBe(2);
  expect(report.summary).toMatchObject({ sessions: 1, scored: 1, accuracy: 100, total: 60000 });
  expect(report.words).toMatchObject([{ ur: 'سیب', group: 'consistent', clarity: 48 },
    { group: 'unscored', clarity: null }]);
  expect(report.newWords).toBe(1);
  const pdf = JSON.stringify(reportPages(report));
  for (const label of ['Silent Screen', 'سیب', 'علی', '۳۰ دن کی پیش رفت کا خلاصہ']) expect(pdf).toContain(label);
  for (const label of [child._id, session.clientId, 'کیفیت اور سکون کے وقفے', 'undefined', 'NaN']) {
    expect(pdf).not.toContain(label);
  }
});

test('the chosen period and explicit permission gate what the renderer can see', () => {
  const source = prepareReport(records, child, 7, now);
  expect(compileReport(source, { ...options, sections: { words: true } })).not.toHaveProperty('summary');
  expect(() => compileReport(source, { ...options, sections: { mood: true } })).toThrow();
  expect(() => compileReport(source, { ...options, sections: {} })).toThrow();
  expect(() => prepareReport(records, { _id: 'other' }, 7, now)).toThrow();
  const later = prepareReport(records, child, 7, now + 8 * 86400000);
  expect(later.empty).toBe(true);
  expect(() => compileReport(later, options)).toThrow();
  const allowed = prepareReport({ ...records, observations: true }, child, 7, now);
  expect(compileReport(allowed, { ...options, sections: { mood: true } }).mood.shares).toBeNull();
});

test.each(['en', 'ur'])('long word lists keep the header and footer inside every A4 page (%s)', (language) => {
  const data = compileReport(prepareReport(records, child, 14, now), { child, language, sections: { words: true } });
  data.words = Array.from({ length: 85 }, (_, i) => ({ ...data.words[0], en: 'Word ' + i }));
  const pages = reportPages(data);
  expect(pages.length).toBeGreaterThan(3);
  pages.forEach((page, i) => {
    const labels = page.filter(([kind]) => kind === 1).map((command) => command[9]);
    expect(labels).toContain('Silent Screen');
    expect(labels).toContain((i + 1) + '  /  ' + pages.length);
    for (const [, x, y, width, height] of page) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(595.01);
      expect(y + height).toBeLessThanOrEqual(842.01);
    }
  });
  expect(JSON.stringify(pages)).toContain('Word 84');
});
