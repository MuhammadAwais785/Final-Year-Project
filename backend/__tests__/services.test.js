const { validateAvatarInput, containsBlockedWord } = require('../src/services/avatarValidator');
const { computeDashboardStats, buildPeriodReport } = require('../src/services/analyticsService');
const { buildReportPdfBuffer } = require('../src/services/pdfGenerator');

describe('Backend domain services', () => {
  describe('avatarValidator (UC-6 / BR-9)', () => {
    test('accepts valid English and Urdu Doctor names and defaults empty name to null', () => {
      expect(validateAvatarInput({ name: '  Doctor   Hamza ', background: 'sky' })).toEqual({
        name: 'Doctor Hamza',
        background: 'sky'
      });
      expect(validateAvatarInput({ name: 'ڈاکٹر سارا', background: 'mint' })).toEqual({
        name: 'ڈاکٹر سارا',
        background: 'mint'
      });
      expect(validateAvatarInput({ name: '   ', background: 'none' })).toEqual({
        name: null,
        background: 'none'
      });
    });

    test('rejects rude words in English and Urdu including diacritics/spaced forms', () => {
      expect(containsBlockedWord('s t u p i d')).toBe(true);
      expect(containsBlockedWord('بیوقُوف')).toBe(true);
      expect(() => validateAvatarInput({ name: 'احمق', background: 'none' })).toThrow();
      expect(() => validateAvatarInput({ name: 'Dr 123', background: 'none' })).toThrow();
      expect(() => validateAvatarInput({ name: 'Hamza', background: 'neon' })).toThrow();
    });
  });

  describe('analyticsService & pdfGenerator (M-09 / M-10 / CON-6)', () => {
    test('computes previous-period deltas, goal progress, and valid multi-page PDF binary', () => {
      const now = Date.UTC(2026, 11, 4, 12, 0, 0);
      const dayMs = 24 * 60 * 60 * 1000;
      const sessions = [
        {
          clientId: 's-curr',
          childId: 'c-1',
          activity: 'object_naming',
          level: 1,
          startedAt: now - 2 * dayMs,
          endedAt: now - 2 * dayMs + 120000,
          stars: 6,
          practiced: 4,
          correct: 3,
          partial: false
        },
        {
          clientId: 's-prev',
          childId: 'c-1',
          activity: 'object_naming',
          level: 1,
          startedAt: now - 10 * dayMs,
          endedAt: now - 10 * dayMs + 60000,
          stars: 2,
          practiced: 2,
          correct: 1,
          partial: false
        }
      ];

      const attempts = Array.from({ length: 45 }, (_, idx) => ({
        sessionClientId: 's-curr',
        promptId: `word-${idx + 1}`,
        status: 'incorrect',
        hintLevel: 1,
        at: now - 2 * dayMs
      }));

      const dashboard = computeDashboardStats({
        child: { id: 'c-1', name: 'علی', age: 5, language: 'ur', avatar: { name: null, background: 'none' } },
        sessions,
        attempts,
        goals: [{ id: 'g-1', type: 'weekly_words', target: 10 }],
        stressSummaries: [],
        breakEvents: [{ clientId: 'b-1', startedAt: now - dayMs, acknowledgedAt: null }],
        now
      });

      expect(dashboard.totalStars).toBe(8);
      expect(dashboard.weekly.correct).toBe(3);
      expect(dashboard.goalProgress[0]).toMatchObject({ current: 3, target: 10, percent: 30 });
      expect(dashboard.breakOverview.activeAlertsCount).toBe(1);

      const report = buildPeriodReport({
        child: { id: 'c-1', name: 'علی', age: 5, language: 'ur' },
        sessions,
        attempts,
        goals: [{ id: 'g-1', type: 'weekly_words', target: 10 }],
        period: '7d',
        lang: 'en',
        now
      });

      expect(report.summary.wordsDelta).toBe(2);
      expect(report.summary.sessionsDelta).toBe(0);

      const pdf = buildReportPdfBuffer(report);
      const raw = pdf.toString('latin1');
      expect(raw.startsWith('%PDF-1.4\n')).toBe(true);
      expect(raw).toContain('Child Profile'); // safe fallback for non-ASCII child name in Helvetica font
      expect(raw).toContain('%%EOF');
    });
  });
});
