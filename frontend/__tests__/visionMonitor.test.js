/**
 * M05 — Vision AI: visionMonitor & buildStressSummary tests (BR-24, BR-25)
 */

jest.mock('../src/modules/m01_onboarding/consentStore', () => ({
  loadConsent: jest.fn(),
}));

const { loadConsent } = require('../src/modules/m01_onboarding/consentStore');
const { visionMonitor, subscribeIndicators, buildStressSummary } = require('../src/modules/m05_vision_ai');
const { ACTIVITIES } = require('../src/utils/constants');

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('subscribeIndicators (BR-24, BR-25)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    visionMonitor.simulateIndicators(null);
  });

  test('does not emit when consent is missing or cameraAllowed is false', async () => {
    loadConsent.mockResolvedValueOnce(null);
    const cb1 = jest.fn();
    const unsub1 = subscribeIndicators('child1', cb1, { intervalMs: 20 });
    await flush();
    expect(cb1).not.toHaveBeenCalled();
    unsub1();

    loadConsent.mockResolvedValueOnce({ cameraAllowed: false, derivedSyncAllowed: true });
    const cb2 = jest.fn();
    const unsub2 = subscribeIndicators('child1', cb2, { intervalMs: 20 });
    await flush();
    expect(cb2).not.toHaveBeenCalled();
    unsub2();
  });

  test('emits 0–1 indicator snapshots when cameraAllowed is true and stops on unsubscribe', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true, derivedSyncAllowed: false });
    visionMonitor.simulateIndicators({ stress: 0.72, frustration: 0.5, boredom: 0.2, confidence: 0.8 });

    const cb = jest.fn();
    const unsub = subscribeIndicators('child1', cb, { intervalMs: 500, now: () => 12345 });
    await flush();

    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith({
      stress: 0.72,
      frustration: 0.5,
      boredom: 0.2,
      confidence: 0.8,
      at: 12345,
    });

    unsub();
  });
});

describe('buildStressSummary (BR-24, BR-25)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const sampleIndicators = [
    { stress: 0.6, at: 1000 },
    { stress: 0.8, at: 5000 },
  ];

  test('returns null if cameraAllowed or derivedSyncAllowed is false', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true, derivedSyncAllowed: false });
    expect(
      await buildStressSummary({ childId: 'c1', activity: ACTIVITIES.OBJECT_NAMING, indicators: sampleIndicators }),
    ).toBeNull();

    loadConsent.mockResolvedValueOnce({ cameraAllowed: false, derivedSyncAllowed: true });
    expect(
      await buildStressSummary({ childId: 'c1', activity: ACTIVITIES.OBJECT_NAMING, indicators: sampleIndicators }),
    ).toBeNull();
  });

  test('returns numeric stress summary with clientId when both consent flags are true', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true, derivedSyncAllowed: true });
    const summary = await buildStressSummary({
      childId: 'c1',
      activity: ACTIVITIES.SOUND_IMITATION,
      indicators: sampleIndicators,
      now: () => 99999,
    });

    expect(summary).toEqual({
      clientId: expect.any(String),
      childId: 'c1',
      activity: ACTIVITIES.SOUND_IMITATION,
      avgStress: 0.7,
      peakStress: 0.8,
      sampleCount: 2,
      at: 99999,
    });
  });

  test('returns null when indicators array is empty', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true, derivedSyncAllowed: true });
    expect(await buildStressSummary({ childId: 'c1', activity: ACTIVITIES.OBJECT_NAMING, indicators: [] })).toBeNull();
  });
});
