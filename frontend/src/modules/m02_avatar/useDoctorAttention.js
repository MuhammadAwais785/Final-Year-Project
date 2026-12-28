import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { MAX_SAMPLE_GAP } from '../m05_vision_ai/cameraAdapter';
import { useGameCamera } from '../m05_vision_ai/useGameCamera';
import { createAttentionController, invitation } from './attentionController';
import { createAttentionSession } from './attentionSession';

// This hook owns only the invitation. The game retains exclusive control
// of the recorder, scoring, feedback, and whether a pause is safe.
export function useDoctorAttention({ child, enabled, roundEnded, receptive, voice, canSpeak, canPause,
  onCue, onPause, onSessionSaved, sessionClientId }) {
  const childId = child?._id;
  // Keep the child's turn and voice interval across camera restarts,
  // rotation and short breaks. A replay starts with a fresh controller.
  const controller = useMemo(() => childId && !roundEnded
    ? createAttentionController(MAX_SAMPLE_GAP) : null, [childId, roundEnded]);
  const language = child?.language === 'ur' ? 'ur' : 'en';
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const { active, start, status, turnOff, historyError } = useGameCamera(
    childId, !roundEnded && enabled && voice.inFront, onSessionSaved, sessionClientId,
  );
  const [gesture, setGesture] = useState(null);
  const [inviting, setInviting] = useState(false);
  const controls = useRef(null);
  const current = useRef(null);
  current.current = { childId, receptive: active && receptive, voice, canSpeak, canPause, onCue, onPause };
  const line = invitation(language, child?.name);
  const personalized = !!child?.name?.trim();

  useEffect(() => {
    setGesture(null);
    setInviting(false);
    if (!active) return undefined;
    const session = createAttentionSession({
      controller, childId, line, personalized, getGame: () => current.current,
      setGesture, setInviting,
    });
    controls.current = session;
    const stop = start(session);
    return () => {
      controls.current = null;
      stop();
    };
  }, [active, childId, controller, landscape, line, personalized, start]);

  const dismiss = useCallback(() => controls.current?.dismiss(), []);
  useEffect(() => { if (!receptive) controls.current?.interrupt(); }, [receptive]);
  return {
    status, turnOff, dismiss, historyError,
    gesture: active && receptive ? gesture : null,
    message: active && receptive && (inviting || gesture === 'attention' || gesture === 'point') ? line : null,
  };
}
