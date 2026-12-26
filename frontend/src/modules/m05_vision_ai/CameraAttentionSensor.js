import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useCameraDevice } from 'react-native-vision-camera';
import { Camera } from 'react-native-vision-camera-face-detector';
import { loadConsent, subscribeConsent } from '../m01_onboarding/consentStore';
import { hasCameraPermission } from '../../utils/permissions';
import { createCameraAttentionHandler } from './cameraAdapter';

/**
 * M05 — Vision AI: Consent-gated front-camera attention sensor (FR-4, BR-24, BR-25).
 *
 * Mounts `<Camera>` (front camera, 4 fps ML Kit face detection) ONLY when:
 *   1. Saved consent for `childId` has `cameraAllowed === true`
 *   2. OS camera permission is already granted (`hasCameraPermission()`)
 *   3. The app is active in the foreground
 *
 * Extracts only face presence + head angles (`classificationMode: 'none'`, `landmarkMode: 'none'`,
 * `contourMode: 'none'`). Never displays a recording, and never saves or uploads frames (BR-25).
 */
const FACE_OPTIONS = {
  performanceMode: 'fast',
  classificationMode: 'none',
  landmarkMode: 'none',
  contourMode: 'none',
  cameraFacing: 'front',
};

export default function CameraAttentionSensor({ childId, onAttentionChange }) {
  const cameraRef = useRef(null);
  const device = useCameraDevice('front');
  const [allowed, setAllowed] = useState(false);

  const handler = useMemo(() => createCameraAttentionHandler(), []);
  useEffect(() => () => handler.dispose(), [handler]);

  useEffect(() => {
    if (!childId) {
      setAllowed(false);
      return undefined;
    }

    let cancelled = false;
    const refresh = async () => {
      if (AppState.currentState === 'background') {
        if (!cancelled) setAllowed(false);
        return;
      }
      try {
        const consent = await loadConsent(childId);
        const permitted = consent?.cameraAllowed === true && (await hasCameraPermission());
        if (!cancelled) setAllowed(Boolean(permitted));
      } catch {
        if (!cancelled) setAllowed(false);
      }
    };

    const unsubConsent = subscribeConsent(childId, refresh);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
      else if (!cancelled) setAllowed(false);
    });
    refresh();

    return () => {
      cancelled = true;
      unsubConsent();
      appSub.remove();
    };
  }, [childId]);

  const handleFaces = useCallback((faces) => {
    const snapshot = handler.onFaces(faces);
    if (snapshot) onAttentionChange?.(snapshot);
  }, [handler, onAttentionChange]);

  if (!allowed || !device) return null;

  return (
    <View style={styles.hidden} pointerEvents="none" accessible={false}>
      <Camera
        ref={cameraRef}
        style={styles.hidden}
        device={device}
        isActive={allowed}
        faceDetectionOptions={FACE_OPTIONS}
        faceDetectionCallback={handleFaces}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
