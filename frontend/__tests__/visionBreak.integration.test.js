import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveConsent } from '../src/modules/m01_onboarding/consentStore';
import { createVisionMonitor } from '../src/modules/m05_vision_ai/visionMonitor';
import { getStressSummaries } from '../src/modules/m05_vision_ai/stressStore';
import useGameIndicators from '../src/modules/m05_vision_ai/useGameIndicators';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
}));

// No model is installed. Supply an explicit synthetic signal to exercise the
// future handoff from the vision window to the game's break and save handlers.
test.each([
  [false, true, false], [true, false, false], [true, true, true],
])('synthetic break with sharing at capture %s and at save %s', async (capture, atSave, stored) => {
  const storage = new Map();
  AsyncStorage.getItem.mockImplementation(async (key) => storage.get(key) ?? null);
  AsyncStorage.setItem.mockImplementation(async (key, value) => storage.set(key, value));
  const consent = (allowed) => saveConsent('kid', {
    audioLocalAllowed: true, cameraAllowed: true, derivedSyncAllowed: allowed,
  });
  await consent(capture);
  const open = jest.fn();
  const saved = jest.fn();
  let onIndicators;
  function Game() {
    onIndicators = useGameIndicators('kid', 'object_naming', open, saved);
    return null;
  }
  let tree;
  await act(async () => { tree = ReactTestRenderer.create(<Game />); });
  const monitor = createVisionMonitor({ onIndicators, onReset: jest.fn(), onSample: jest.fn() });
  const face = (at) => ({ at, quality: 'single', yaw: 40, smile: 0 });
  for (let at = 0; at <= 12000; at += 250) monitor.observe(face(at));
  expect(open).not.toHaveBeenCalled();
  for (let at = 12250; at <= 22500; at += 250) {
    monitor.observe(face(at), { canShare: capture, expression: { at, stress: 0.9, confidence: 1 } });
  }
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({
    stressedActivity: 'object_naming', avgStress: capture ? 0.9 : null, peakStress: capture ? 0.9 : null,
  }));
  if (capture !== atSave) await consent(atSave);
  await act(async () => { tree.unmount(); });
  expect(saved).toHaveBeenCalledTimes(stored ? 1 : 0);
  expect(await getStressSummaries('kid')).toHaveLength(stored ? 1 : 0);
});
