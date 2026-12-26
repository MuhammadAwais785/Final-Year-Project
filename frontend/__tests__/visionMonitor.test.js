/**
 * M05 — Vision AI: visionMonitor, attention signal, CameraAttentionSensor & buildStressSummary tests
 * Covers KAAM 1–3 (FR-4, BR-24, BR-25)
 */

const React = require('react');
const ReactTestRenderer = require('react-test-renderer');

jest.mock('../src/modules/m01_onboarding/consentStore', () => ({
  loadConsent: jest.fn(),
  subscribeConsent: jest.fn(() => jest.fn()),
}));
jest.mock('../src/utils/permissions', () => ({ hasCameraPermission: jest.fn(async () => true) }));

const { loadConsent } = require('../src/modules/m01_onboarding/consentStore');
const { hasCameraPermission } = require('../src/utils/permissions');
const {
  visionMonitor,
  subscribeIndicators,
  buildStressSummary,
  computeAttentionFromFace,
  createCameraAttentionHandler,
  extractFaceAngles,
  CameraAttentionSensor,
  DEFAULT_SAMPLE_INTERVAL_MS,
} = require('../src/modules/m05_vision_ai');
const { ACTIVITIES, ATTENTION } = require('../src/utils/constants');

const flush = () => new Promise((resolve) => setImmediate(resolve));
const act = ReactTestRenderer.act;

describe('subscribeIndicators (BR-24, BR-25)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    hasCameraPermission.mockResolvedValue(true);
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

  test('emits indicator snapshots when cameraAllowed is true and stops on unsubscribe', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true, derivedSyncAllowed: false });
    visionMonitor.simulateIndicators({ attention: 0.9, stress: 0.2, frustration: 0.1, boredom: 0.1, confidence: 0.95 });

    const cb = jest.fn();
    const unsub = subscribeIndicators('child1', cb, { intervalMs: 500, now: () => 12345 });
    await flush();

    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({
      attention: 0.9,
      stress: 0.2,
      frustration: 0.1,
      boredom: 0.1,
      confidence: 0.95,
      at: 12345,
    }));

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
    expect(await buildStressSummary({ childId: 'c1', activity: ACTIVITIES.OBJECT_NAMING, indicators: [] })).toBeNull();
    expect(loadConsent).not.toHaveBeenCalled();
  });
});

describe('computeAttentionFromFace & lookedAway signal (KAAM 1–3, FR-4)', () => {
  test('sampling interval stays within 2–5 fps (200–500 ms)', () => {
    expect(DEFAULT_SAMPLE_INTERVAL_MS).toBeGreaterThanOrEqual(200);
    expect(DEFAULT_SAMPLE_INTERVAL_MS).toBeLessThanOrEqual(500);
  });

  test('centered face yields high attention and lookingAway = false', () => {
    const res = computeAttentionFromFace({
      facePresent: true,
      yawAngle: 4,
      pitchAngle: 3,
      rollAngle: 1,
    });
    expect(res.facePresent).toBe(true);
    expect(res.lookingAway).toBe(false);
    expect(res.attention).toBe(1);
    expect(res.stress).toBe(0);
  });

  test('missing face sets attention = 0, lookingAway = true, and NEVER raises stress (no false break)', () => {
    const missing = computeAttentionFromFace(null);
    expect(missing.facePresent).toBe(false);
    expect(missing.lookingAway).toBe(true);
    expect(missing.attention).toBe(0);
    expect(missing.stress).toBe(0);
  });

  test('turned head (> MAX_HEAD_ANGLE_DEG) drops attention without fake stress weights', () => {
    const turned = computeAttentionFromFace({
      facePresent: true,
      yawAngle: 30,
      pitchAngle: 5,
      rollAngle: 0,
    });
    expect(turned.lookingAway).toBe(true);
    expect(turned.attention).toBeLessThan(0.3);
    expect(turned.stress).toBe(0);
  });

  test('extractFaceAngles keeps only presence and head angles (drops smile/bounds/etc.)', () => {
    expect(extractFaceAngles([])).toEqual({ facePresent: false });
    expect(extractFaceAngles([{ yawAngle: 12, pitchAngle: -4, rollAngle: 2, smilingProbability: 0.9, bounds: { x: 1 } }])).toEqual({
      facePresent: true,
      yawAngle: 12,
      pitchAngle: -4,
      rollAngle: 2,
    });
  });

  test('lookedAway becomes true only after > 5s looking away and resets when child looks back (FR-4)', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true, derivedSyncAllowed: false });
    const cb = jest.fn();
    const unsub = subscribeIndicators('child-attn', cb, { intervalMs: 5000, now: () => 1000 });
    await flush();

    // Child covers camera or looks away at t=2000 (0ms away → lookedAway false)
    const s1 = visionMonitor.pushFaceFrame({ facePresent: false }, () => 2000);
    expect(s1.lookingAway).toBe(true);
    expect(s1.lookedAway).toBe(false);
    expect(s1.awayDurationMs).toBe(0);

    // Still away at t=6500 (4500ms <= 5000ms → lookedAway still false)
    const s2 = visionMonitor.pushFaceFrame({ facePresent: false }, () => 6500);
    expect(s2.lookedAway).toBe(false);
    expect(s2.awayDurationMs).toBe(4500);

    // Still away at t=7200 (5200ms > 5000ms → lookedAway becomes true)
    const s3 = visionMonitor.pushFaceFrame({ facePresent: false }, () => 7200);
    expect(s3.awayDurationMs).toBeGreaterThan(ATTENTION.LOOKED_AWAY_MS);
    expect(s3.lookedAway).toBe(true);
    expect(s3.stress).toBe(0); // stepping out of frame never causes false stress break

    // Child looks back at screen at t=7600 → resets immediately
    const s4 = visionMonitor.pushFaceFrame({ facePresent: true, yawAngle: 2, pitchAngle: 1 }, () => 7600);
    expect(s4.lookingAway).toBe(false);
    expect(s4.lookedAway).toBe(false);
    expect(s4.awayDurationMs).toBe(0);
    expect(s4.attention).toBe(1);

    unsub();
  });

  test('createCameraAttentionHandler throttles at 4 fps and handles both onFrame and onFaces', async () => {
    let clock = 10000;
    const detectFaces = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([
      { yawAngle: 2, pitchAngle: 1, rollAngle: 0 },
    ]);

    const handler = createCameraAttentionHandler({ detectFaces, now: () => clock });
    expect(await handler.onFrame({ id: 'before-consent' })).toBeNull();
    expect(detectFaces).not.toHaveBeenCalled();

    loadConsent.mockResolvedValueOnce({ cameraAllowed: true });
    const unsubscribe = subscribeIndicators('c1', jest.fn());
    await flush();

    const r1 = await handler.onFrame({ id: 'raw-frame-1' });
    expect(r1.facePresent).toBe(false);
    expect(r1.attention).toBe(0);

    clock = 10100; // within 250ms → skipped before calling ML Kit
    expect(await handler.onFrame({ id: 'raw-frame-2' })).toBeNull();
    expect(detectFaces).toHaveBeenCalledTimes(1);

    clock = 10300;
    const r3 = await handler.onFrame({ id: 'raw-frame-3' });
    expect(r3.facePresent).toBe(true);
    expect(r3.attention).toBe(1);

    clock = 10600;
    const r4 = handler.onFaces([{ yawAngle: 28, pitchAngle: 0, rollAngle: 0 }]);
    expect(r4.lookingAway).toBe(true);
    expect(r4.attention).toBeLessThan(0.4);

    handler.dispose();
    unsubscribe();
  });
});

describe('CameraAttentionSensor component (BR-24)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    loadConsent.mockReset();
    hasCameraPermission.mockResolvedValue(true);
  });

  test('does not mount Camera when cameraAllowed is false', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: false });
    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(React.createElement(CameraAttentionSensor, { childId: 'c1' }));
    });
    expect(tree.root.findAllByProps({ testID: 'vision-face-camera' })).toHaveLength(0);
    await act(async () => tree.unmount());
  });

  test('mounts front Camera with classification/landmark/contour disabled when cameraAllowed is true', async () => {
    loadConsent.mockResolvedValueOnce({ cameraAllowed: true });
    let tree;
    await act(async () => {
      tree = ReactTestRenderer.create(React.createElement(CameraAttentionSensor, { childId: 'c1' }));
    });
    const cam = tree.root.findByProps({ testID: 'vision-face-camera' });
    expect(cam.props.isActive).toBe(true);
    expect(cam.props.faceDetectionOptions).toEqual(expect.objectContaining({
      classificationMode: 'none',
      landmarkMode: 'none',
      contourMode: 'none',
      cameraFacing: 'front',
    }));
    await act(async () => tree.unmount());
  });
});
