/**
 * M05 — Vision AI: visionMonitor & buildStressSummary tests (BR-24, BR-25)
 */

jest.mock('../src/modules/m01_onboarding/consentStore', () => ({
  loadConsent: jest.fn(),
}));

const { loadConsent } = require('../src/modules/m01_onboarding/consentStore');
const {
  visionMonitor,
  subscribeIndicators,
  buildStressSummary,
  computeStressFromFace,
  createCameraStressHandler,
  createStressSessionTracker,
  DEFAULT_SAMPLE_INTERVAL_MS,
} = require('../src/modules/m05_vision_ai');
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

describe('computeStressFromFace & pushFaceFrame (ML Kit landmarks, 2–5 fps)', () => {
  test('sampling interval stays within 2–5 fps (200–500 ms)', () => {
    expect(DEFAULT_SAMPLE_INTERVAL_MS).toBeGreaterThanOrEqual(200);
    expect(DEFAULT_SAMPLE_INTERVAL_MS).toBeLessThanOrEqual(500);
  });

  test('calm centered smiling face yields low stress and high confidence', () => {
    const res = computeStressFromFace({
      facePresent: true,
      smilingProbability: 0.8,
      leftEyeOpenProbability: 0.9,
      rightEyeOpenProbability: 0.9,
      headEulerAngleY: 2,
      headEulerAngleX: 1,
      headEulerAngleZ: 0,
    });
    expect(res.stress).toBeLessThan(0.25);
    expect(res.confidence).toBeGreaterThanOrEqual(0.85);
  });

  test('missing face or turned head with no smile raises stress', () => {
    const missing = computeStressFromFace(null);
    expect(missing.stress).toBeGreaterThanOrEqual(0.6);

    const tense = computeStressFromFace({
      facePresent: true,
      smilingProbability: 0.05,
      leftEyeOpenProbability: 0.15,
      rightEyeOpenProbability: 0.15,
      headEulerAngleY: 32,
      headEulerAngleX: 20,
    });
    expect(tense.stress).toBeGreaterThanOrEqual(0.65);
  });

  test('pushFaceFrame throttles frames at 4 fps and notifies consent-gated subscribers', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true, derivedSyncAllowed: false });
    const cb = jest.fn();
    const unsub = subscribeIndicators('child-cam', cb, { intervalMs: 5000, now: () => 5000 });
    await flush();

    // First frame at t=6000 emits; second frame 50ms later is throttled; frame at 6300 emits
    const first = visionMonitor.pushFaceFrame({ facePresent: true, smilingProbability: 0.9 }, () => 6000);
    const throttled = visionMonitor.pushFaceFrame({ facePresent: true, smilingProbability: 0.1 }, () => 6050);
    const third = visionMonitor.pushFaceFrame({ facePresent: false }, () => 6300);

    expect(first).not.toBeNull();
    expect(throttled).toBeNull();
    expect(third.stress).toBeGreaterThanOrEqual(0.65);
    // 1 initial tick + 2 pushed frames = 3 calls
    expect(cb).toHaveBeenCalledTimes(3);

    unsub();
  });

  test('createCameraStressHandler throttles ML Kit detection and maps no-face frames', async () => {
    let clock = 10000;
    const detectFaces = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([
      { smilingProbability: 0.85, leftEyeOpenProbability: 0.95, rightEyeOpenProbability: 0.95, headEulerAngleY: 0 },
    ]);

    const handler = createCameraStressHandler({ detectFaces, now: () => clock });

    const r1 = await handler.onFrame({ id: 'raw-frame-1' });
    expect(r1.stress).toBeGreaterThanOrEqual(0.6);

    clock = 10100; // within 250ms → skipped before calling ML Kit
    expect(await handler.onFrame({ id: 'raw-frame-2' })).toBeNull();
    expect(detectFaces).toHaveBeenCalledTimes(1);

    clock = 10300;
    const r3 = await handler.onFrame({ id: 'raw-frame-3' });
    expect(r3.stress).toBeLessThan(0.25);
    expect(detectFaces).toHaveBeenCalledTimes(2);

    handler.dispose();
  });

  test('createStressSessionTracker triggers break automatically on sustained stress (M-05 → M-07)', async () => {
    loadConsent.mockResolvedValue({ cameraAllowed: true, derivedSyncAllowed: true });
    let clock = 20000;
    const onBreakTriggered = jest.fn();

    const tracker = createStressSessionTracker({
      childId: 'c-break',
      activity: ACTIVITIES.OBJECT_NAMING,
      onBreakTriggered,
      intervalMs: 60000,
      now: () => clock,
    });
    await flush();

    // Push sustained high stress across >= 80% of 10s window (23000 → 31000, aging out initial 20000 sample)
    clock = 23000;
    visionMonitor.pushFaceFrame({ facePresent: false }, () => clock);
    clock = 27000;
    visionMonitor.pushFaceFrame({ facePresent: false }, () => clock);
    clock = 31000;
    visionMonitor.pushFaceFrame({ facePresent: false }, () => clock);

    await flush();
    expect(onBreakTriggered).toHaveBeenCalledTimes(1);
    expect(onBreakTriggered).toHaveBeenCalledWith(expect.objectContaining({
      stressedActivity: ACTIVITIES.OBJECT_NAMING,
      summary: expect.objectContaining({
        clientId: expect.any(String),
        childId: 'c-break',
        activity: ACTIVITIES.OBJECT_NAMING,
      }),
    }));

    tracker.stop();
  });
});
