const { containsBlockedWord } = require('../src/shared/avatarNames');
const { validateAvatarInput } = require('../src/services/avatarValidator');
const { computeDashboardStats, buildPeriodReport } = require('../src/services/analyticsService');
const { buildReportPdfBuffer, buildReportHtml, escapeHtml } = require('../src/services/pdfGenerator');
const { MemoryRateLimitStore } = require('../src/middleware/rateLimit');
const { validateAttemptRecord, toResponse } = require('../src/models/Attempt');

describe('Backend domain services', () => {
  describe('speech accuracy (BR-22)', () => {
    const now = Date.UTC(2026, 11, 28, 12);
    const session = {
      clientId: 'round', activity: 'object_naming', startedAt: now - 60000,
      endedAt: now, practiced: 6, correct: 4, stars: 8, partial: false
    };
    const attempt = (promptId, status, score, index) => ({
      sessionClientId: session.clientId, promptId, at: now - 10000 + index, status, score, hintLevel: 0
    });
    test('one clear miss and four matches over six questions produce 80% on every surface', () => {
      const attempts = [
        attempt('cat', 'incorrect', 0, 1), attempt('cat', 'recognized', 85, 2),
        attempt('dog', 'recognized', 100, 3), attempt('car', 'recognized', 100, 4),
        attempt('apple', 'recognized', 100, 5), attempt('ball', 'incorrect', 0, 6),
        ...Array.from({ length: 5 }, (_, i) => attempt('hat', 'inconclusive', 0, i + 7))
      ];
      const data = { now, sessions: [session, session], attempts: [...attempts, attempts[1]].reverse() };
      const expected = { scored: 5, matched: 4, independent: 3, accuracyPercent: 80 };
      const dashboard = computeDashboardStats(data);
      expect(dashboard.weekly).toMatchObject({ ...expected, practiced: 6, stars: 8 });
      const report = buildPeriodReport(data);
      expect(report.summary).toMatchObject(expected);
      expect(report.activityBreakdown.find((a) => a.activity === session.activity)).toMatchObject(expected);
      expect(report.formattedText).toContain('4/5 (80%)');
      expect(report.formattedText).toContain('Correct without help: 3');
      expect(dashboard.vocabularyGrowth.at(-1).wordsCorrect).toBe(3);
      expect(report.summary.wordsDelta).toBe(3);
      expect(buildReportHtml(report)).toContain('4/5 (80%)');
      expect(buildReportPdfBuffer(report).toString('latin1')).toContain('4/5');
    });

    test('old zeros on unclear or silent turns and a parent decision cannot create a percentage', () => {
      const report = buildPeriodReport({
        now, lang: 'ur', sessions: [{ ...session, correct: 1, practiced: 3 }],
        attempts: [attempt('cat', 'inconclusive', 0, 1), attempt('ball', 'no_response', 0, 2),
          attempt('car', 'incorrect', 0, 3), attempt('car', 'recognized', null, 4)]
      });
      expect(report.summary).toMatchObject({ scored: 0, accuracyPercent: null, practiced: 3 });
      expect(report.summary).toMatchObject({ independent: 0, wordsDelta: 0 });
      expect(report.formattedText).toContain('—');
      expect(buildReportHtml(report)).not.toContain('null%');
      expect(buildReportPdfBuffer(report).toString('latin1')).toContain('N/A');
    });

    test('a partial answer survives sync and a later match replaces it without earning mastery', () => {
      const close = attempt('ball', 'partial', 50, 1);
      const saved = validateAttemptRecord(close);
      expect(toResponse(saved)).toMatchObject(close);
      for (const score of [null, 0, 100]) {
        expect(() => validateAttemptRecord({ ...close, score })).toThrow();
      }
      const input = { now, sessions: [{ ...session, practiced: 1, correct: 0, stars: 0 }],
        attempts: [close], goals: [{ type: 'weekly_words', target: 1 }] };
      const report = buildPeriodReport(input);
      expect(report.summary).toMatchObject({ scored: 1, matched: 0, partialMatches: 1, independent: 0 });
      expect(report.goalProgress[0].current).toBe(0);
      expect(report.formattedText).toContain('Close answers: 1');
      expect(buildReportPdfBuffer(report).toString('latin1')).toContain('Close answers: 1');
      expect(buildReportPdfBuffer(report).toString('latin1')).toContain('ball | 50/100 | Close');
      expect(buildReportHtml({ ...report, language: 'ur' })).toContain('50/100 | قریب');
      const after = computeDashboardStats({ ...input, attempts: [close, attempt('ball', 'recognized', 90, 2)] });
      expect(after.weekly).toMatchObject({ scored: 1, matched: 1, partialMatches: 0, independent: 0 });
      expect(after.goalProgress[0].current).toBe(1);
      expect(after.clarity.map((row) => row.score)).toEqual([90, 50]);
      expect(after.vocabularyGrowth.at(-1).wordsCorrect).toBe(0);
    });

    test('repeated targets stay separate at the cap and a partial round excludes its open question', () => {
      const attempts = Array.from({ length: 5 }, (_, i) => attempt('cat', 'incorrect', 0, i));
      attempts.push(attempt('cat', 'recognized', 85, 5), attempt('dog', 'incorrect', 0, 6));
      const data = { now, sessions: [{ ...session, practiced: 2, correct: 1, partial: true }], attempts };
      expect(computeDashboardStats(data).weekly).toMatchObject({ matched: 1, scored: 2, accuracyPercent: 50 });
    });
  });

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
    test('one copy per child and round contributes to reports, daily badges and speech accuracy', () => {
      const now = Date.UTC(2026, 11, 4, 19, 5);
      const child = { id: 'a', age: 4 };
      const speech = { childId: 'a', clientId: 'same', activity: 'object_naming', endedAt: now,
        practiced: 6, correct: 2, partial: false, stars: 4 };
      const balloon = { childId: 'a', clientId: 'same', mode: 'blow_balloon', turns: 3, stars: 6, endedAt: now };
      const previous = { ...balloon, clientId: 'partial', turns: 1, stars: 2, endedAt: now - 10 * 60000 };
      const input = {
        now, child, tzOffsetMinutes: 300,
        sessions: [speech, speech, { ...speech, childId: 'b', clientId: 'other' }],
        playRewards: [balloon, balloon, previous, { ...balloon, childId: 'b', clientId: 'other' },
          { ...balloon, clientId: 'invalid', stars: 99 }]
      };
      const dashboard = computeDashboardStats(input);
      expect(dashboard).toMatchObject({
        totalStars: 12, todayStars: 10, milestoneReachedToday: true,
        trophies: { today: 10, dailyBadges: 1, goldStars: 2 },
        weekly: { sessionsCount: 1, practiced: 6, correct: 2, stars: 12 }
      });
      const report = buildPeriodReport({ ...input, period: 'custom', from: now - 60000, to: now });
      expect(report.summary).toMatchObject({ sessionsCount: 1, starsEarned: 10, totalStars: 12 });
      expect(report.activityBreakdown.find((row) => row.activity === speech.activity))
        .toMatchObject({ sessionsCount: 1, starsEarned: 4, totalPracticed: 6 });
    });

    test('current goals in dashboard and exports use the same week, verified prompts and complete daily minutes', () => {
      const now = Date.UTC(2026, 11, 4, 12);
      const ago = now - 9 * 86400000;
      const data = {
        now,
        sessions: [
          { clientId: 's', activity: 'object_naming', startedAt: now - 599999, endedAt: now, correct: 2 },
          { clientId: 'older', activity: 'object_naming', startedAt: ago - 50000, endedAt: ago, correct: 1 }
        ],
        attempts: [
          { sessionClientId: 's', promptId: 'cat', status: 'recognized', score: 90 },
          { sessionClientId: 's', promptId: 'cat', status: 'recognized', score: 90 },
          { sessionClientId: 's', promptId: 'dog', status: 'incorrect' },
          { sessionClientId: 'older', promptId: 'bird', status: 'recognized', score: 90 }
        ],
        goals: [
          { type: 'skill', skill: 'naming_animals' }, { type: 'skill', skill: 'colours' },
          { type: 'daily_minutes', target: 10 }, { type: 'weekly_words', target: 10 }
        ]
      };
      const dashboard = computeDashboardStats(data);
      const report = buildPeriodReport({ ...data, period: '30d' });
      expect(report.goalProgress).toEqual(dashboard.goalProgress);
      expect(report.goalProgress.map((goal) => goal.current)).toEqual([1, 0, 9, 1]);
      expect(report.goalProgress[0].percent).toBeNull();
      const pdf = buildReportPdfBuffer(report).toString('latin1');
      expect(pdf).toContain('Animals');
      expect(pdf).toContain('1 different name said correctly in 7 days');
      const html = buildReportHtml({ ...report, language: 'ur' });
      expect(html).toContain('جانور');
      expect(html).not.toContain('null%');
    });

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

      for (const promptId of ['cat', 'ball', 'dog']) {
        attempts.push({ sessionClientId: 's-curr', promptId, status: 'recognized', score: 90, hintLevel: 0, at: now - 2 * dayMs });
      }
      attempts.push({ sessionClientId: 's-prev', promptId: 'cat', status: 'recognized', score: 90,
        hintLevel: 0, at: now - 10 * dayMs });

      const dashboard = computeDashboardStats({
        child: { id: 'c-1', name: 'علی', age: 5, language: 'ur', avatar: { name: null, background: 'none' } },
        sessions,
        attempts,
        goals: [{ id: 'g-1', type: 'weekly_words', target: 10 }],
        stressSummaries: [],
        breakEvents: [
          { clientId: 'legacy', startedAt: now - dayMs, acknowledgedAt: null },
          { clientId: 'b-1', childId: 'c-1', triggerType: 'sustained_stress', recovery: 'persistent',
            startedAt: now - 120000, endedAt: now - 90000, acknowledgedAt: null },
          { clientId: 'b-2', childId: 'c-1', triggerType: 'sustained_stress', recovery: 'persistent',
            startedAt: now - 30000, endedAt: now, acknowledgedAt: null }
        ],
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

      const urReport = buildPeriodReport({
        child: { id: 'c-1', name: 'علی <tag>', age: 5, language: 'ur' },
        sessions,
        attempts,
        goals: [{ id: 'g-1', type: 'weekly_words', target: 10 }],
        period: '7d',
        lang: 'ur',
        now
      });
      const html = buildReportHtml(urReport);
      expect(html).toContain('dir="rtl"');
      expect(html).toContain('علی &lt;tag&gt;');
      expect(escapeHtml('&"<>')).toBe('&amp;&quot;&lt;&gt;');
    });
  });

  describe('MemoryRateLimitStore', () => {
    test('caps bucket count via LRU eviction so untrusted flood traffic stays bounded', () => {
      const store = new MemoryRateLimitStore(3);
      store.set('ip-1', [Date.now()], 60000);
      store.set('ip-2', [Date.now()], 60000);
      store.set('ip-3', [Date.now()], 60000);
      // Touch ip-1 so ip-2 becomes oldest
      store.set('ip-1', [Date.now()], 60000);
      store.set('ip-4', [Date.now()], 60000);

      expect(store.hits.size).toBe(3);
      expect(store.get('ip-2')).toEqual([]);
      expect(store.get('ip-1')).toHaveLength(1);
      expect(store.get('ip-4')).toHaveLength(1);
    });
  });
});
