import { loadConsent } from '../src/modules/m01_onboarding/consentStore';
import { readFaceObservation, DEFAULT_SAMPLE_INTERVAL_MS } from '../src/modules/m05_vision_ai/cameraAdapter';
import { buildStressSummary, createVisionMonitor } from '../src/modules/m05_vision_ai/visionMonitor';
import { createStressMonitor } from '../src/modules/m05_vision_ai/stressSignal';
import { shouldStartBreak } from '../src/modules/m07_intervention/shouldStartBreak';
import { ACTIVITIES } from '../src/utils/constants';

jest.mock('../src/modules/m01_onboarding/consentStore', () => ({ loadConsent: jest.fn() }));

describe('On-device observations', () => {
  test('keeps only limited measurements and preserves a real zero', () => {
    expect(DEFAULT_SAMPLE_INTERVAL_MS).toBe(250);
    expect(readFaceObservation({
      faceState: 'single', at: 100, yaw: 0, pitch: 7, roll: -10, smile: 0,
      leftEyeOpen: 2, rightEyeOpen: 0.5, frame: {}, token: 'private', stress: 1,
    })).toEqual({
      quality: 'single', at: 100, yaw: 0, pitch: 7, roll: -10, smile: 0,
      leftEyeOpen: null, rightEyeOpen: 0.5,
    });
  });

  test('older installs can drive attention and side views have no frontal probabilities', () => {
    expect(readFaceObservation({ yaw: 20, at: 7, smile: 1, leftEyeOpen: 1 })).toMatchObject({
      quality: 'single', yaw: 20, smile: null, leftEyeOpen: null, rightEyeOpen: null, pitch: null,
    });
  });

  test('missing, ambiguous and malformed samples interrupt the Doctor', () => {
    const handlers = { onSample: jest.fn(), onReset: jest.fn(), onIndicators: jest.fn() };
    const monitor = createVisionMonitor(handlers);
    for (const faceState of ['missing', 'multiple', 'unclear']) {
      monitor.observe(readFaceObservation({ at: 100, faceState, yaw: 45 }));
    }
    monitor.observe(readFaceObservation({ at: 300, yaw: 95 }));
    expect(handlers.onReset).toHaveBeenCalledTimes(4);
    expect(handlers.onSample).not.toHaveBeenCalled();
    expect(handlers.onIndicators).not.toHaveBeenCalled();
  });

  test('head turns, closed eyes and low smile never supply an expression estimate', () => {
    const handlers = { onSample: jest.fn(), onReset: jest.fn(), onIndicators: jest.fn() };
    const monitor = createVisionMonitor(handlers);
    for (let at = 0; at <= 12000; at += 250) {
      monitor.observe(readFaceObservation({ at, yaw: at ? 45 : 0, smile: 0, leftEyeOpen: 0, rightEyeOpen: 0 }));
    }
    expect(handlers.onSample).toHaveBeenLastCalledWith(45, 12000);
    expect(handlers.onIndicators).not.toHaveBeenCalled();
  });
});

describe('Expression window with synthetic inputs', () => {
  const signal = (at, stress, confidence = 1) => ({ at, stress, confidence });

  test('favours recent reliable estimates and rejects mismatches, gaps and duplicates', () => {
    const monitor = createStressMonitor();
    monitor.observe(signal(0, 0), 0);
    const latest = monitor.observe(signal(500, 1), 500);
    expect(latest[1].stress).toBeGreaterThan(0.5);
    expect(monitor.observe(signal(750, 1, 0.3), 750)).toBeNull();
    expect(monitor.observe(signal(1000, 1), 1000)).toHaveLength(1);
    expect(monitor.observe(signal(1000, 1), 1000)).toBeNull();
    expect(monitor.observe(signal(1250, 1), 1300)).toBeNull();
    expect(monitor.observe(signal(1500, NaN), 1500)).toBeNull();
    monitor.observe(signal(1750, 1), 1750);
    expect(monitor.observe(signal(3000, 1), 3000)).toHaveLength(1);
  });

  test('a single spike or two partial windows cannot start a break', () => {
    const onIndicators = jest.fn();
    const monitor = createVisionMonitor({ onSample: jest.fn(), onReset: jest.fn(), onIndicators });
    const feed = (at) => monitor.observe({ at, quality: 'single', yaw: 0 }, { expression: signal(at, 0.9) });
    const decision = () => shouldStartBreak(onIndicators.mock.calls.slice(-1)[0][0]).startBreak;
    feed(0);
    expect(decision()).toBe(false);
    for (let at = 250; at <= 5000; at += 250) feed(at);
    monitor.reset();
    for (let at = 5250; at <= 10000; at += 250) feed(at);
    expect(decision()).toBe(false);
    for (let at = 10250; at <= 13500; at += 250) feed(at);
    expect(decision()).toBe(true);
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
